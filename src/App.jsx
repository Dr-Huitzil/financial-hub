import { parseLocalDate } from './utils/dateUtils';
import { useState, useEffect, useMemo, useRef } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { collection, onSnapshot, doc, setDoc, addDoc, deleteDoc, updateDoc } from "firebase/firestore";
import { auth, db, isFirebaseConfigured } from "./firebase";

import InvestmentsTab from "./components/InvestmentsTab";
import SavingsPlanner from "./features/planner/SavingsPlanner";
import ReportsFolder from "./features/reports/ReportsFolder";
import SetupTab from "./components/SetupTab";
import Login from "./components/Login";

import MainLayout from "./components/layout/MainLayout";
import Dashboard from "./features/dashboard/Dashboard";
import BudgetFolder from "./features/budget/BudgetFolder";
import TransactionModal from "./components/TransactionModal";
import UserProfile from "./components/UserProfile";
import SettingsModal from "./components/SettingsModal";
import { useApp } from "./context/useApp.js";

import { initialUpcomingPayments, savingsGoals as initialGoals } from "./data/financialData";
import { generateDemoTransactions } from "./data/demoDataGenerator";
import { aggregateFinancialData } from "./data/financialDataSync";

const DEFAULT_CATEGORIES = {
  Income: ["Paycheck 1", "Paycheck 2", "Overtime On Call", "Mileage", "Commission", "Business", "Side hustle", "Interest", "School Refund", "Cash"],
  Expense: ["Groceries", "Restaurant", "Games", "Fuel", "Car Maintenance", "Clothing", "Childcare", "Home", "Entertainment", "Pets", "Travel", "Electronics", "Personal Care", "Jessica", "Prison", "Snacks", "Work Equipment", "Gift", "Hobbies", "Thrifting", "Fast Food", "School"],
  Bill: ["Electricity", "Rent", "Insurance (Ford)", "Insurance (Volks)", "YouTube Premium", "Google One", "Cricket", "Post Office", "Mind Melt", "Websites", "WiFi", "KikOff", "Prison"],
  Debt: ["Discover It", "Freedom Chase", "Amazon Chase", "Sapphire Chase", "Personal Loans", "Capital One 1", "Capital One 2", "Credit One 1", "Credit One 2"]
};

const DEFAULT_CREDIT_CARDS = [
  { id: "discover-it", name: "Discover It", limit: 5000, balance: 1250 },
  { id: "freedom-chase", name: "Freedom Chase", limit: 3000, balance: 450 },
  { id: "amazon-chase", name: "Amazon Chase", limit: 4500, balance: 800 },
  { id: "sapphire-chase", name: "Sapphire Chase", limit: 12000, balance: 1800 },
  { id: "capital-one-1", name: "Capital One 1", limit: 2000, balance: 150 },
  { id: "capital-one-2", name: "Capital One 2", limit: 2500, balance: 350 },
  { id: "credit-one-1", name: "Credit One 1", limit: 1000, balance: 400 },
  { id: "credit-one-2", name: "Credit One 2", limit: 1000, balance: 250 }
];

const DEFAULT_BUDGET_LIMITS = {
  "Rent": 1800,
  "Discover It": 500,
  "Amazon Chase": 350,
  "Electricity": 150,
  "Groceries": 450,
  "Fuel": 250,
  "Fast Food": 150,
  "Personal Care": 100,
  "Entertainment": 150,
  "Restaurant": 200,
  "Car Maintenance": 300,
  "Electronics": 500
};

const DEFAULT_STARTING_BALANCES = {
  Checking: 0,
  "Physical Cash": 0,
  "Savings Pool": 0
};

export default function App() {
  const { isReadOnly, activeYear } = useApp();
  const [user, setUser] = useState(null);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [activeTab, setActiveTab] = useState("dashboard");
  const [plannerSubTab, setPlannerSubTab] = useState("goals");
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // General ledger states
  const [transactions, setTransactions] = useState([]);
  const [goals, setGoals] = useState([]);
  const [upcomingPayments, setUpcomingPayments] = useState([]);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [creditCards, setCreditCards] = useState(DEFAULT_CREDIT_CARDS);
  const [budgetLimits, setBudgetLimits] = useState(DEFAULT_BUDGET_LIMITS);
  const [startingBalances, setStartingBalances] = useState(DEFAULT_STARTING_BALANCES);
  const [categoryRules, setCategoryRules] = useState([]);
  const [authLoading, setAuthLoading] = useState(Boolean(auth));

  // Global Error/Toast State
  const [toast, setToast] = useState({ visible: false, message: "", type: "error", onUndo: null });
  const toastTimerRef = useRef(null);
  const showToast = (message, type = "error", onUndo = null) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ visible: true, message, type, onUndo });
    toastTimerRef.current = setTimeout(() => {
      setToast(prev => ({ ...prev, visible: false, onUndo: null }));
    }, onUndo ? 6000 : 5000);
  };

  // Auth State Listener
  useEffect(() => {
    if (!auth) return undefined;
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        setIsDemoMode(false);
      } else {
        setUser(null);
        // Clear live states on logout
        if (!isDemoMode) {
          setTransactions([]);
          setGoals([]);
          setUpcomingPayments([]);
        }
      }
      setAuthLoading(false);
    });
    return unsubscribe;
  }, [isDemoMode]);

  // Firestore Dynamic Database Sync
  useEffect(() => {
    if (!user || !db) return;

    // 1. Sync Transactions
    const txRef = collection(db, "users", user.uid, "transactions");
    const unsubTx = onSnapshot(txRef, (snapshot) => {
      const txList = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data()
      }));
      setTransactions(txList);
    }, (error) => {
      console.error("Firestore Sync Error (Transactions):", error);
      showToast("Unable to sync transactions. Connection issue.", "error");
    });

    // 2. Sync Savings Goals
    const goalsRef = collection(db, "users", user.uid, "savingsGoals");
    const unsubGoals = onSnapshot(goalsRef, (snapshot) => {
      const goalsList = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data()
      }));
      setGoals(goalsList);
    }, (error) => {
      console.error("Firestore Sync Error (Goals):", error);
      showToast("Unable to sync savings goals. Connection issue.", "error");
    });

    // 3. Sync Upcoming Payments Checklists
    const paymentsRef = collection(db, "users", user.uid, "upcomingPayments");
    const unsubPayments = onSnapshot(paymentsRef, (snapshot) => {
      const paymentsList = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data()
      })).sort((a, b) => parseLocalDate(a.dueDate) - parseLocalDate(b.dueDate));
      setUpcomingPayments(paymentsList);
    }, (error) => {
      console.error("Firestore Sync Error (Payments):", error);
      showToast("Unable to sync upcoming payments. Connection issue.", "error");
    });

    // 4. Sync Setup settings (Categories & Credit Cards & Budget Limits)
    const settingsRef = doc(db, "users", user.uid, "settings", "comptroller");
    const unsubSettings = onSnapshot(settingsRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.categories) {
          setCategories(data.categories);
        }
        if (data.creditCards) {
          setCreditCards(data.creditCards);
        }
        if (data.budgetLimits) {
          setBudgetLimits(data.budgetLimits);
        }
        if (data.startingBalances) {
          setStartingBalances(data.startingBalances);
        }
        if (Array.isArray(data.categoryRules)) {
          setCategoryRules(data.categoryRules);
        }
      } else {
        // Seed default categories in Firestore
        setDoc(settingsRef, { 
          categories: DEFAULT_CATEGORIES, 
          creditCards: DEFAULT_CREDIT_CARDS,
          budgetLimits: DEFAULT_BUDGET_LIMITS,
          startingBalances: DEFAULT_STARTING_BALANCES
        }).catch(err => {
          console.error("Failed to seed default settings:", err);
          showToast("Failed to initialize profile settings.", "error");
        });

        // Seed default goals and payments on first login (when settings doesn't exist)
        initialGoals.forEach((goal) => {
          setDoc(doc(goalsRef, String(goal.id)), goal).catch(console.error);
        });
        initialUpcomingPayments.forEach((payment) => {
          setDoc(doc(paymentsRef, String(payment.id)), payment).catch(console.error);
        });
      }
    }, (error) => {
      console.error("Firestore Sync Error (Settings):", error);
      showToast("Unable to sync settings. Connection issue.", "error");
    });

    return () => {
      unsubTx();
      unsubGoals();
      unsubPayments();
      unsubSettings();
    };
  }, [user]);

  // Enter Demo / Guest Mode Handler
  const handleEnterDemoMode = () => {
    setIsDemoMode(true);
    setTransactions(generateDemoTransactions());
    setUpcomingPayments(initialUpcomingPayments);
    setGoals(initialGoals);
    setCreditCards(DEFAULT_CREDIT_CARDS);
    setBudgetLimits(DEFAULT_BUDGET_LIMITS);
    setStartingBalances(DEFAULT_STARTING_BALANCES);
    setActiveTab("dashboard");
  };

  // Sign out / Exit Demo mode
  const handleLogout = async () => {
    try {
      if (isDemoMode) {
        setIsDemoMode(false);
        setTransactions([]);
        setGoals([]);
        setUpcomingPayments([]);
        setCreditCards(DEFAULT_CREDIT_CARDS);
        setBudgetLimits(DEFAULT_BUDGET_LIMITS);
        setStartingBalances(DEFAULT_STARTING_BALANCES);
      } else if (auth) {
        await signOut(auth);
      }
      setActiveTab("dashboard");
    } catch (err) {
      console.error("Logout Error:", err);
      showToast("Failed to securely log out.", "error");
    }
  };

  // 1. Post a new transaction voucher
  const handleAddTransaction = async (newTx) => {
    try {
      const txArray = Array.isArray(newTx) ? newTx : [newTx];
      if (isDemoMode) {
        setTransactions((prev) => {
          const newTxs = txArray.map((tx, idx) => ({ ...tx, id: `demo-${Date.now()}-${idx}` }));
          return [...newTxs, ...prev];
        });
      } else if (user) {
        const txCollectionRef = collection(db, "users", user.uid, "transactions");
        for (const tx of txArray) {
          await addDoc(txCollectionRef, tx);
        }
      }
    } catch (err) {
      console.error("handleAddTransaction Error:", err);
      showToast("Failed to post transaction voucher.", "error");
      throw err; // re-throw to allow modals to block close
    }
  };

  // 2. Void / Delete a transaction voucher (with Undo toast)
  const handleDeleteTransaction = async (id) => {
    const deletedTx = transactions.find((tx) => tx.id === id);
    try {
      if (isDemoMode) {
        setTransactions(prev => prev.filter((tx) => tx.id !== id));
      } else if (user) {
        await deleteDoc(doc(db, "users", user.uid, "transactions", id));
      }
      if (deletedTx) {
        const restPayload = { ...deletedTx };
        delete restPayload.id;
        showToast("Transaction voucher voided.", "notice", async () => {
          await handleAddTransaction(restPayload);
        });
      }
    } catch (err) {
      console.error("handleDeleteTransaction Error:", err);
      showToast("Failed to void transaction.", "error");
    }
  };

  // 3. Edit / Update an existing transaction voucher
  const handleUpdateTransaction = async (id, updatedTx) => {
    try {
      if (isDemoMode) {
        setTransactions(transactions.map((tx) => tx.id === id ? { ...tx, ...updatedTx } : tx));
      } else if (user) {
        await updateDoc(doc(db, "users", user.uid, "transactions", id), updatedTx);
      }
    } catch (err) {
      console.error("handleUpdateTransaction Error:", err);
      showToast("Failed to update transaction record.", "error");
      throw err;
    }
  };

  // 5. Authorize new savings goal milestone
  const handleAddGoal = async (newGoal) => {
    try {
      if (isDemoMode) {
        setGoals([...goals, { ...newGoal, id: Date.now() }]);
      } else if (user) {
        await setDoc(doc(db, "users", user.uid, "savingsGoals", String(newGoal.id)), newGoal);
      }
    } catch (err) {
      console.error("handleAddGoal Error:", err);
      showToast("Failed to authorize new savings goal.", "error");
    }
  };

  // 6. Delete savings goal milestone
  const handleDeleteGoal = async (id) => {
    try {
      if (isDemoMode) {
        setGoals(goals.filter((g) => g.id !== id));
      } else if (user) {
        await deleteDoc(doc(db, "users", user.uid, "savingsGoals", String(id)));
      }
    } catch (err) {
      console.error("handleDeleteGoal Error:", err);
      showToast("Failed to revoke savings goal.", "error");
    }
  };

  // 7. Update savings goal fields
  const handleUpdateGoal = async (id, updatedFields) => {
    try {
      if (isDemoMode) {
        setGoals(goals.map((g) => (g.id === id ? { ...g, ...updatedFields } : g)));
      } else if (user) {
        await setDoc(doc(db, "users", user.uid, "savingsGoals", String(id)), updatedFields, { merge: true });
      }
    } catch (err) {
      console.error("handleUpdateGoal Error:", err);
      showToast("Failed to update savings goal parameters.", "error");
    }
  };

  // 8. Update customized categories registry
  const handleUpdateCategories = async (newCategories) => {
    try {
      setCategories(newCategories);
      if (isDemoMode) {
        // Keep in local guest state
      } else if (user) {
        await setDoc(doc(db, "users", user.uid, "settings", "comptroller"), { categories: newCategories }, { merge: true });
      }
    } catch (err) {
      console.error("handleUpdateCategories Error:", err);
      showToast("Failed to update custom categories.", "error");
    }
  };

  // 12. Update credit card portfolio
  const handleUpdateCreditCards = async (newCreditCards) => {
    try {
      setCreditCards(newCreditCards);
      if (isDemoMode) {
        // Keep in local guest state
      } else if (user) {
        await setDoc(doc(db, "users", user.uid, "settings", "comptroller"), { creditCards: newCreditCards }, { merge: true });
      }
    } catch (err) {
      console.error("handleUpdateCreditCards Error:", err);
      showToast("Failed to update credit portfolios.", "error");
    }
  };

  // 13. Update customized budget limits registry
  const handleUpdateBudgetLimits = async (newBudgetLimits) => {
    try {
      setBudgetLimits(newBudgetLimits);
      if (isDemoMode) {
        // Keep in local guest state
      } else if (user) {
        await setDoc(doc(db, "users", user.uid, "settings", "comptroller"), { budgetLimits: newBudgetLimits }, { merge: true });
      }
    } catch (err) {
      console.error("handleUpdateBudgetLimits Error:", err);
      showToast("Failed to update budget thresholds.", "error");
    }
  };

  // 15. Update custom category auto-rules
  const handleUpdateCategoryRules = async (newRules) => {
    try {
      setCategoryRules(newRules);
      if (isDemoMode) {
        // Keep in local guest state
      } else if (user) {
        await setDoc(doc(db, "users", user.uid, "settings", "comptroller"), { categoryRules: newRules }, { merge: true });
      }
    } catch (err) {
      console.error("handleUpdateCategoryRules Error:", err);
      showToast("Failed to save categorization rules.", "error");
      throw err;
    }
  };

  // 16. Batch update existing transactions (conflict fixes / rule sweeps)
  const handleBatchUpdateTransactions = async (updates = []) => {
    if (!Array.isArray(updates) || updates.length === 0) return;
    try {
      if (isDemoMode) {
        const patchMap = new Map(updates.map((u) => [u.id, u.patch]));
        setTransactions((prev) =>
          prev.map((tx) => (patchMap.has(tx.id) ? { ...tx, ...patchMap.get(tx.id) } : tx))
        );
      } else if (user) {
        for (const u of updates) {
          await updateDoc(doc(db, "users", user.uid, "transactions", u.id), u.patch);
        }
      }
    } catch (err) {
      console.error("handleBatchUpdateTransactions Error:", err);
      showToast("Failed to apply batch transaction updates.", "error");
      throw err;
    }
  };

  // 17. Save rule and immediately apply to matching uncategorized transactions
  const handleSaveRuleAndApply = async (rule, targetIds = [], patch = {}) => {
    await handleUpdateCategoryRules([rule, ...categoryRules]);
    const updates = targetIds.map((id, idx) => ({
      id,
      patch: idx === 0
        ? { ...patch, type: rule.type, category: rule.category }
        : { type: rule.type, category: rule.category, ...(patch.fromAccount ? { fromAccount: patch.fromAccount } : {}), ...(patch.toAccount ? { toAccount: patch.toAccount } : {}) }
    }));
    if (updates.length > 0) {
      await handleBatchUpdateTransactions(updates);
      showToast(`Saved rule "${rule.label}" and updated ${updates.length} transaction(s).`, "notice");
    }
  };

  // 14. Update starting balances
  const handleUpdateStartingBalances = async (newBalances) => {
    try {
      setStartingBalances(newBalances);
      if (isDemoMode) {
        // Keep in local guest state
      } else if (user) {
        await setDoc(doc(db, "users", user.uid, "settings", "comptroller"), { startingBalances: newBalances }, { merge: true });
      }
    } catch (err) {
      console.error("handleUpdateStartingBalances Error:", err);
      showToast("Failed to update baseline balances.", "error");
    }
  };

  // 9. Add recurring scheduled payment
  const handleAddPayment = async (newPayment) => {
    try {
      if (isDemoMode) {
        setUpcomingPayments([...upcomingPayments, newPayment].sort((a, b) => parseLocalDate(a.dueDate) - parseLocalDate(b.dueDate)));
      } else if (user) {
        await setDoc(doc(db, "users", user.uid, "upcomingPayments", String(newPayment.id)), newPayment);
      }
    } catch (err) {
      console.error("handleAddPayment Error:", err);
      showToast("Failed to schedule payment.", "error");
    }
  };

  // 10. Delete scheduled recurring payment
  const handleDeletePayment = async (id) => {
    try {
      if (isDemoMode) {
        setUpcomingPayments(upcomingPayments.filter((p) => p.id !== id));
      } else if (user) {
        await deleteDoc(doc(db, "users", user.uid, "upcomingPayments", String(id)));
      }
    } catch (err) {
      console.error("handleDeletePayment Error:", err);
      showToast("Failed to remove scheduled payment.", "error");
    }
  };

  // 11. Edit scheduled payment parameters
  const handleUpdatePayment = async (id, updatedFields) => {
    try {
      if (isDemoMode) {
        setUpcomingPayments(
          upcomingPayments.map((p) => (p.id === id ? { ...p, ...updatedFields } : p))
            .sort((a, b) => parseLocalDate(a.dueDate) - parseLocalDate(b.dueDate))
        );
      } else if (user) {
        await setDoc(doc(db, "users", user.uid, "upcomingPayments", String(id)), updatedFields, { merge: true });
      }
    } catch (err) {
      console.error("handleUpdatePayment Error:", err);
      showToast("Failed to update payment parameters.", "error");
    }
  };

  // Compute live cumulative aggregations from raw transaction flow
  const aggregatedData = useMemo(
    () => aggregateFinancialData(transactions, goals, startingBalances, activeYear),
    [transactions, goals, startingBalances, activeYear]
  );

  const renderActiveTab = () => {
    switch (activeTab) {
      case "dashboard":
        return (
          <Dashboard 
            transactions={transactions}
            creditCards={creditCards}
            upcomingPayments={upcomingPayments}
            startingBalances={startingBalances}
            categories={categories}
            onUpdateTransaction={handleUpdateTransaction}
            onSaveRuleAndApply={handleSaveRuleAndApply}
          />
        );
      case "budget":
        return (
          <BudgetFolder 
            transactions={transactions}
            budgetLimits={budgetLimits}
            categories={categories}
            onDeleteTransaction={handleDeleteTransaction}
            onUpdateTransaction={handleUpdateTransaction}
          />
        );
      case "reports":
        return (
          <ReportsFolder 
            transactions={transactions}
            goals={goals}
            startingBalances={startingBalances}
          />
        );
      case "planner":
        return (
          <div style={{ display: "flex", flexDirection: "column", width: "100%" }}>
            {/* Sloped inner folder dividers for Savings vs Investments */}
            <div className="budget-tabs-container">
              <button
                className={`budget-month-tab ${plannerSubTab === "goals" ? "active" : ""}`}
                onClick={() => setPlannerSubTab("goals")}
              >
                Milestone Savings
              </button>
              <button
                className={`budget-month-tab ${plannerSubTab === "investments" ? "active" : ""}`}
                onClick={() => setPlannerSubTab("investments")}
              >
                Investment Projections
              </button>
            </div>

            <div className="budget-ledger-sheet">
              {plannerSubTab === "goals" ? (
                <SavingsPlanner 
                  goals={goals}
                  onAddGoal={handleAddGoal}
                  onDeleteGoal={handleDeleteGoal}
                  onUpdateGoal={handleUpdateGoal}
                />
              ) : (
                <InvestmentsTab investmentGrowthData={aggregatedData.investmentGrowthData} />
              )}
            </div>
          </div>
        );
      case "setup":
        return (
          <SetupTab
            categories={categories}
            onUpdateCategories={handleUpdateCategories}
            upcomingPayments={upcomingPayments}
            onAddPayment={handleAddPayment}
            onDeletePayment={handleDeletePayment}
            onUpdatePayment={handleUpdatePayment}
            creditCards={creditCards}
            onUpdateCreditCards={handleUpdateCreditCards}
            budgetLimits={budgetLimits}
            onUpdateBudgetLimits={handleUpdateBudgetLimits}
            transactions={transactions}
            goals={goals}
            isDemoMode={isDemoMode}
            startingBalances={startingBalances}
            onUpdateStartingBalances={handleUpdateStartingBalances}
            categoryRules={categoryRules}
            onUpdateCategoryRules={handleUpdateCategoryRules}
            onBatchAddTransactions={handleAddTransaction}
            onBatchUpdateTransactions={handleBatchUpdateTransactions}
          />
        );
      default:
        return (
          <Dashboard 
            transactions={transactions}
            creditCards={creditCards}
            upcomingPayments={upcomingPayments}
            startingBalances={startingBalances}
            categories={categories}
            onUpdateTransaction={handleUpdateTransaction}
            onSaveRuleAndApply={handleSaveRuleAndApply}
          />
        );
    }
  };

  if (authLoading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "100vh", color: "var(--color-manila-light)" }}>
        <h2 style={{ fontFamily: "var(--font-typewriter)", fontSize: "20px" }}>UNLOCKING LEDGER AUTHORIZATIONS...</h2>
      </div>
    );
  }

  // Auth gate
  if (!user && !isDemoMode) {
    return <Login onDemoMode={handleEnterDemoMode} firebaseConfigured={isFirebaseConfigured} />;
  }

  return (
    <MainLayout activeTab={activeTab} setActiveTab={setActiveTab} transactions={transactions}>
      {/* Binder Header */}
      <div className="folder-header">
        <div className="folder-title-block">
          <h1 className="folder-title-main">COVE</h1>
          <p className="folder-subtitle">
            {isDemoMode ? "Personal Finance Tracker — DEMO VISITOR" : `Personal Finance Tracker — ID: ${user.email.toUpperCase()}`}
          </p>
        </div>

        <div className="folder-badge-strip">
          <UserProfile
            user={user}
            isDemoMode={isDemoMode}
            onSettingsClick={() => setIsSettingsOpen(true)}
            onLogout={handleLogout}
          />
        </div>
      </div>

      {/* Tab Content Paper View */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        {renderActiveTab()}
      </div>

      {/* Tactile Page Footer elements */}
      <div 
        style={{ 
          marginTop: 'auto', 
          paddingTop: '20px', 
          borderTop: '1px dashed var(--color-paper-grid)', 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          fontSize: '11px', 
          fontFamily: 'var(--font-ledger)',
          color: 'rgba(32,30,28,0.5)'
        }}
      >
        <span>Cove Financial Hub</span>
        <span>FOLIO NO. 2026-XLSX-001</span>
      </div>

      {/* Floating Transaction Modal trigger FAB */}
      {!isReadOnly && (
        <TransactionModal 
          categories={categories}
          onAddTransaction={handleAddTransaction}
        />
      )}

      {/* Settings Modal */}
      <SettingsModal 
        isOpen={isSettingsOpen} 
        onClose={() => setIsSettingsOpen(false)} 
      />

      {/* Global Toast Notification */}
      {toast.visible && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: "fixed",
            bottom: "24px",
            right: "24px",
            backgroundColor: "var(--color-paper-light)",
            border: `2.5px dashed ${toast.type === "error" ? "var(--color-stamp-red)" : "var(--color-stamp-green)"}`,
            padding: "14px 18px",
            borderRadius: "8px",
            boxShadow: "0 10px 25px rgba(0,0,0,0.3)",
            display: "flex",
            alignItems: "center",
            gap: "12px",
            zIndex: 9999,
            maxWidth: "calc(100vw - 32px)",
            animation: "scaleInModal 0.25s cubic-bezier(0.175, 0.885, 0.32, 1.15)"
          }}
        >
          <span className={`stamp stamp-${toast.type === "error" ? "red" : "green"}`} style={{ fontSize: "11px", padding: "4px 8px", transform: "rotate(-3deg)" }}>
            {toast.type === "error" ? "ERROR" : "NOTICE"}
          </span>
          <span style={{ fontFamily: "var(--font-sans)", fontSize: "14px", fontWeight: "700", color: "var(--color-ink-dark)" }}>
            {toast.message}
          </span>
          {toast.onUndo && (
            <button
              type="button"
              onClick={async () => {
                const undoFn = toast.onUndo;
                setToast(prev => ({ ...prev, visible: false, onUndo: null }));
                await undoFn();
              }}
              style={{
                padding: "5px 10px",
                fontFamily: "var(--font-accent)",
                fontSize: "11px",
                fontWeight: "bold",
                textTransform: "uppercase",
                backgroundColor: "var(--color-ink-blue)",
                color: "var(--color-paper-light)",
                border: "none",
                borderRadius: "4px",
                cursor: "pointer"
              }}
            >
              Undo
            </button>
          )}
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setToast(prev => ({ ...prev, visible: false, onUndo: null }))}
            style={{ background: "none", border: "none", cursor: "pointer", fontSize: "20px", color: "rgba(32,30,28,0.5)", display: "flex" }}
            onMouseOver={(e) => e.currentTarget.style.color = "var(--color-ink-dark)"}
            onMouseOut={(e) => e.currentTarget.style.color = "rgba(32,30,28,0.5)"}
          >
            &times;
          </button>
        </div>
      )}
    </MainLayout>
  );
}
