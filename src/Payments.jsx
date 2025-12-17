import React, { useState, useEffect } from "react";
import { collection, getDocs, doc, getDoc } from "firebase/firestore";
import { db } from "./firebase";
import Pagination from "@mui/material/Pagination";
import Stack from "@mui/material/Stack";
import Shimmer from "./components/Shimmer.jsx";
import "./layout.css";

function Payments() {
  const [subscriptionPayments, setSubscriptionPayments] = useState([]);
  const [operationPayments, setOperationPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("subscription"); // "subscription" or "operation"
  const [page, setPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState("");
  const rowsPerPage = 10;

  useEffect(() => {
    const fetchPayments = async () => {
      try {
        setLoading(true);

        // Fetch subscription payments from users collection
        const usersSnapshot = await getDocs(collection(db, "users"));
        const subPayments = [];

        for (const userDoc of usersSnapshot.docs) {
          const userData = userDoc.data();
          
          // Check if user has paymentHistory
          if (userData.paymentHistory) {
            // paymentHistory can be either an object or an array
            const paymentHistory = Array.isArray(userData.paymentHistory) 
              ? userData.paymentHistory 
              : [userData.paymentHistory];

            for (const payment of paymentHistory) {
              if (payment && payment.transactionId) {
                subPayments.push({
                  paymentId: payment.transactionId,
                  userNicNumber: userData.nicNumber || "N/A",
                  userName: userData.name || "N/A",
                  date: payment.paymentDate,
                  amount: payment.amount || "N/A",
                  planName: payment.planName || "N/A",
                  paymentMethod: payment.paymentMethod || "N/A"
                });
              }
            }
          }
        }

        // Fetch operation payments
        const operationsSnapshot = await getDocs(collection(db, "operations"));
        const opPayments = [];

        for (const opDoc of operationsSnapshot.docs) {
          const operationData = opDoc.data();
          
          if (operationData.totalFee && operationData.userId) {
            try {
              const userDoc = await getDoc(doc(db, "users", operationData.userId));
              if (userDoc.exists()) {
                const userData = userDoc.data();
                opPayments.push({
                  paymentId: opDoc.id,
                  userNicNumber: userData.nicNumber || "N/A",
                  userName: userData.name || "N/A",
                  operationId: opDoc.id,
                  date: operationData.createdAt || operationData.jobStartDate,
                  amount: operationData.totalFee,
                  typeOfService: operationData.typeOfService || "N/A"
                });
              }
            } catch (error) {
              console.error(`Error fetching user ${operationData.userId}:`, error);
            }
          }
        }

        setSubscriptionPayments(subPayments);
        setOperationPayments(opPayments);
      } catch (error) {
        console.error("Error fetching payments:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchPayments();
  }, []);

  // Filter payments based on search
  const getFilteredPayments = (payments) => {
    if (!searchTerm) return payments;

    const searchLower = searchTerm.toLowerCase();
    return payments.filter((payment) =>
      payment.paymentId?.toLowerCase().includes(searchLower) ||
      payment.userNicNumber?.toLowerCase().includes(searchLower) ||
      payment.userName?.toLowerCase().includes(searchLower) ||
      (payment.operationId && payment.operationId.toLowerCase().includes(searchLower))
    );
  };

  const filteredSubscriptionPayments = getFilteredPayments(subscriptionPayments);
  const filteredOperationPayments = getFilteredPayments(operationPayments);

  // Paginate filtered results
  const currentPayments = activeTab === "subscription" 
    ? filteredSubscriptionPayments 
    : filteredOperationPayments;
  
  const startIndex = (page - 1) * rowsPerPage;
  const paginatedPayments = currentPayments.slice(startIndex, startIndex + rowsPerPage);
  const pageCount = Math.max(1, Math.ceil(currentPayments.length / rowsPerPage));

  // Format date helper
  const formatDate = (timestamp) => {
    if (!timestamp) return "N/A";
    try {
      return timestamp.toDate ? timestamp.toDate().toLocaleString() : new Date(timestamp).toLocaleString();
    } catch {
      return "N/A";
    }
  };

  // Reset to first page when switching tabs or changing search
  useEffect(() => {
    setPage(1);
  }, [activeTab, searchTerm]);

  return (
    <div>
      <h1 className="title-center">Payments</h1>

      {/* Tab Buttons */}
      <div style={{ display: "flex", gap: "10px", marginBottom: "20px", justifyContent: "center" }}>
        <button
          onClick={() => setActiveTab("subscription")}
          style={{
            padding: "12px 24px",
            backgroundColor: activeTab === "subscription" ? "#6366f1" : "rgba(99, 102, 241, 0.2)",
            color: "#e0e7ff",
            border: "1px solid rgba(99, 102, 241, 0.3)",
            borderRadius: "8px",
            cursor: "pointer",
            fontWeight: "600",
            transition: "all 0.3s ease"
          }}
        >
          Subscription Payments ({filteredSubscriptionPayments.length})
        </button>
        <button
          onClick={() => setActiveTab("operation")}
          style={{
            padding: "12px 24px",
            backgroundColor: activeTab === "operation" ? "#6366f1" : "rgba(99, 102, 241, 0.2)",
            color: "#e0e7ff",
            border: "1px solid rgba(99, 102, 241, 0.3)",
            borderRadius: "8px",
            cursor: "pointer",
            fontWeight: "600",
            transition: "all 0.3s ease"
          }}
        >
          Operation Payments ({filteredOperationPayments.length})
        </button>
      </div>

      {/* Search Bar */}
      <div className="search-bar">
        <input
          type="text"
          placeholder={`Search by Payment ID, NIC, ${activeTab === "operation" ? "or Operation ID" : "or Name"}...`}
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="input-search"
        />
        <button 
          onClick={() => setSearchTerm("")}
          className="clear-filters-btn"
          title="Clear search"
        >
          Clear
        </button>
      </div>

      {/* Payments List */}
      {loading ? (
        <Shimmer type="table" columns={activeTab === "operation" ? 5 : 4} />
      ) : currentPayments.length > 0 ? (
        <>
          <table className="guards-table">
            <thead>
              <tr>
                <th>Payment ID</th>
                <th>User NIC Number</th>
                {activeTab === "operation" && <th>Operation ID</th>}
                <th>Date</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {paginatedPayments.map((payment, index) => (
                <tr key={payment.paymentId || index}>
                  <td>{payment.paymentId}</td>
                  <td>{payment.userNicNumber}</td>
                  {activeTab === "operation" && <td>{payment.operationId}</td>}
                  <td>{formatDate(payment.date)}</td>
                  <td>Rs. {typeof payment.amount === "number" ? payment.amount.toFixed(2) : payment.amount}</td>
                </tr>
              ))}
            </tbody>
          </table>
          
          <div style={{ display: "flex", justifyContent: "center", marginTop: 16 }}>
            <Stack spacing={2}>
              <Pagination
                count={pageCount}
                page={page}
                onChange={(e, value) => setPage(value)}
                variant="outlined"
                shape="rounded"
                sx={{
                  '& .MuiPaginationItem-root': {
                    backgroundColor: '#ffffff',
                    color: '#555555',
                    borderColor: '#e0e0e0'
                  },
                  '& .MuiPaginationItem-root.Mui-selected': {
                    backgroundColor: '#f2f2f2',
                    color: '#000000'
                  }
                }}
              />
            </Stack>
          </div>
        </>
      ) : (
        <p style={{ textAlign: "center", color: "#e0e7ff", fontSize: "18px" }}>
          No {activeTab === "subscription" ? "subscription" : "operation"} payments found.
        </p>
      )}
    </div>
  );
}

export default Payments;
