import React, { useState } from "react";
import { collection, getDocs, doc, getDoc, deleteDoc, updateDoc, query, where, arrayUnion, arrayRemove } from "firebase/firestore";
import { db } from "./firebase";
import "./layout.css";
import Map from "./components/Map.jsx";

function Settings() {
  const [activeTab, setActiveTab] = useState("guard");
  const [loading, setLoading] = useState(false);
  
  // Guard search
  const [guardServiceNo, setGuardServiceNo] = useState("");
  const [guardData, setGuardData] = useState(null);
  const [guardEditMode, setGuardEditMode] = useState(false);
  const [editedGuardData, setEditedGuardData] = useState({});
  
  // Client search
  const [clientNic, setClientNic] = useState("");
  const [clientData, setClientData] = useState(null);
  const [clientEditMode, setClientEditMode] = useState(false);
  const [editedClientData, setEditedClientData] = useState({});
  const [clientOperationIds, setClientOperationIds] = useState([]);
  const [clientPaymentIds, setClientPaymentIds] = useState([]);
  
  // Operation search
  const [operationId, setOperationId] = useState("");
  const [operationData, setOperationData] = useState(null);
  const [operationEditMode, setOperationEditMode] = useState(false);
  const [editedOperationData, setEditedOperationData] = useState({});
  const [operationGuardData, setOperationGuardData] = useState([]);
  
  // State for adding guards to operation
  const [newGuardId, setNewGuardId] = useState("");
  
  // State for map modal
  const [showMapModal, setShowMapModal] = useState(false);

  // Search for guard by service number
  const handleSearchGuard = async () => {
    if (!guardServiceNo.trim()) {
      alert("Please enter a service number");
      return;
    }
    
    setLoading(true);
    try {
      const q = query(collection(db, "guards"), where("serviceNo", "==", guardServiceNo));
      const querySnapshot = await getDocs(q);
      
      if (!querySnapshot.empty) {
        const docSnap = querySnapshot.docs[0];
        const data = { id: docSnap.id, ...docSnap.data() };
        setGuardData(data);
        setEditedGuardData(data);
        setGuardEditMode(false);
      } else {
        alert("Guard not found with this service number");
        setGuardData(null);
      }
    } catch (error) {
      console.error("Error searching guard:", error);
      alert("Error searching guard");
    } finally {
      setLoading(false);
    }
  };

  // Update guard
  const handleUpdateGuard = async () => {
    if (!guardData) return;
    
    setLoading(true);
    try {
      await updateDoc(doc(db, "guards", guardData.id), editedGuardData);
      alert("Guard updated successfully");
      setGuardData(editedGuardData);
      setGuardEditMode(false);
    } catch (error) {
      console.error("Error updating guard:", error);
      alert("Error updating guard");
    } finally {
      setLoading(false);
    }
  };

  // Delete guard
  const handleDeleteGuard = async () => {
    if (!guardData) return;
    
    if (!confirm(`Are you sure you want to delete guard ${guardData.name}? This action cannot be undone.`)) {
      return;
    }
    
    setLoading(true);
    try {
      await deleteDoc(doc(db, "guards", guardData.id));
      alert("Guard deleted successfully");
      setGuardData(null);
      setGuardServiceNo("");
    } catch (error) {
      console.error("Error deleting guard:", error);
      alert("Error deleting guard");
    } finally {
      setLoading(false);
    }
  };

  // Search for client by NIC number
  const handleSearchClient = async () => {
    if (!clientNic.trim()) {
      alert("Please enter a NIC number");
      return;
    }
    
    setLoading(true);
    try {
      const q = query(collection(db, "users"), where("nicNumber", "==", clientNic));
      const querySnapshot = await getDocs(q);
      
      if (!querySnapshot.empty) {
        const docSnap = querySnapshot.docs[0];
        const data = { id: docSnap.id, ...docSnap.data() };
        setClientData(data);
        setEditedClientData(data);
        setClientEditMode(false);
        
        // Get related operations
        const opsQuery = query(collection(db, "operations"), where("userId", "==", docSnap.id));
        const opsSnapshot = await getDocs(opsQuery);
        const opIds = opsSnapshot.docs.map(doc => doc.id);
        setClientOperationIds(opIds);
        
        // Get payment history IDs
        const paymentIds = [];
        if (data.paymentHistory) {
          const paymentHistory = Array.isArray(data.paymentHistory) ? data.paymentHistory : [data.paymentHistory];
          paymentHistory.forEach(payment => {
            if (payment && payment.transactionId) {
              paymentIds.push(payment.transactionId);
            }
          });
        }
        setClientPaymentIds(paymentIds);
      } else {
        alert("Client not found with this NIC number");
        setClientData(null);
      }
    } catch (error) {
      console.error("Error searching client:", error);
      alert("Error searching client");
    } finally {
      setLoading(false);
    }
  };

  // Update client
  const handleUpdateClient = async () => {
    if (!clientData) return;
    
    setLoading(true);
    try {
      await updateDoc(doc(db, "users", clientData.id), editedClientData);
      alert("Client updated successfully");
      setClientData(editedClientData);
      setClientEditMode(false);
    } catch (error) {
      console.error("Error updating client:", error);
      alert("Error updating client");
    } finally {
      setLoading(false);
    }
  };

  // Delete client
  const handleDeleteClient = async () => {
    if (!clientData) return;
    
    if (!confirm(`Are you sure you want to delete client ${clientData.name}? This will also delete all related operations and data. This action cannot be undone.`)) {
      return;
    }
    
    setLoading(true);
    try {
      // Delete all related operations first
      const opsQuery = query(collection(db, "operations"), where("userId", "==", clientData.id));
      const opsSnapshot = await getDocs(opsQuery);
      const deleteOpsPromises = opsSnapshot.docs.map(doc => deleteDoc(doc.ref));
      await Promise.all(deleteOpsPromises);
      
      // Delete the user
      await deleteDoc(doc(db, "users", clientData.id));
      alert("Client and all related operations deleted successfully");
      setClientData(null);
      setClientNic("");
      setClientOperationIds([]);
      setClientPaymentIds([]);
    } catch (error) {
      console.error("Error deleting client:", error);
      alert("Error deleting client");
    } finally {
      setLoading(false);
    }
  };

  // Search for operation by ID
  const handleSearchOperation = async () => {
    if (!operationId.trim()) {
      alert("Please enter an operation ID");
      return;
    }
    
    setLoading(true);
    try {
      const docSnap = await getDoc(doc(db, "operations", operationId));
      
      if (docSnap.exists()) {
        const data = { id: docSnap.id, ...docSnap.data() };
        setOperationData(data);
        setEditedOperationData(data);
        setOperationEditMode(false);
        
        // Get guard data
        if (data.selectedGuardIds && Array.isArray(data.selectedGuardIds)) {
          const guardPromises = data.selectedGuardIds.map(guardId => getDoc(doc(db, "guards", String(guardId))));
          const guardSnaps = await Promise.all(guardPromises);
          const guards = guardSnaps.map(snap => snap.exists() ? { id: snap.id, ...snap.data() } : null).filter(Boolean);
          setOperationGuardData(guards);
        }
      } else {
        alert("Operation not found with this ID");
        setOperationData(null);
      }
    } catch (error) {
      console.error("Error searching operation:", error);
      alert("Error searching operation");
    } finally {
      setLoading(false);
    }
  };

  // Update operation
  const handleUpdateOperation = async () => {
    if (!operationData) return;
    
    setLoading(true);
    try {
      await updateDoc(doc(db, "operations", operationData.id), editedOperationData);
      alert("Operation updated successfully");
      setOperationData(editedOperationData);
      setOperationEditMode(false);
    } catch (error) {
      console.error("Error updating operation:", error);
      alert("Error updating operation");
    } finally {
      setLoading(false);
    }
  };

  // Add guard to operation
  const handleAddGuardToOperation = async () => {
    if (!operationData || !newGuardId.trim()) {
      alert("Please enter a guard ID");
      return;
    }
    
    setLoading(true);
    try {
      // Check if guard exists
      const guardDoc = await getDoc(doc(db, "guards", newGuardId));
      if (!guardDoc.exists()) {
        alert("Guard not found with this ID");
        setLoading(false);
        return;
      }
      
      // Add guard ID to operation
      const updatedGuardIds = [...(editedOperationData.selectedGuardIds || []), newGuardId];
      setEditedOperationData({ ...editedOperationData, selectedGuardIds: updatedGuardIds });
      
      // Add operation to guard's jobIDs
      await updateDoc(doc(db, "guards", newGuardId), {
        jobIDs: arrayUnion(operationData.id)
      });
      
      // Update local state
      const guardData = { id: guardDoc.id, ...guardDoc.data() };
      setOperationGuardData([...operationGuardData, guardData]);
      
      alert("Guard added successfully");
      setNewGuardId("");
    } catch (error) {
      console.error("Error adding guard:", error);
      alert("Error adding guard");
    } finally {
      setLoading(false);
    }
  };

  // Remove guard from operation
  const handleRemoveGuardFromOperation = async (guardId) => {
    if (!operationData) return;
    
    setLoading(true);
    try {
      // Remove guard ID from operation
      const updatedGuardIds = (editedOperationData.selectedGuardIds || []).filter(id => id !== guardId);
      setEditedOperationData({ ...editedOperationData, selectedGuardIds: updatedGuardIds });
      
      // Remove operation from guard's jobIDs
      await updateDoc(doc(db, "guards", String(guardId)), {
        jobIDs: arrayRemove(operationData.id)
      });
      
      // Update local state
      setOperationGuardData(operationGuardData.filter(g => g.id !== guardId));
      
      alert("Guard removed successfully");
    } catch (error) {
      console.error("Error removing guard:", error);
      alert("Error removing guard");
    } finally {
      setLoading(false);
    }
  };

  // Delete operation
  const handleDeleteOperation = async () => {
    if (!operationData) return;
    
    if (!confirm(`Are you sure you want to delete this operation? This action cannot be undone.`)) {
      return;
    }
    
    setLoading(true);
    try {
      // Remove operation ID from guards' jobIDs
      if (operationData.selectedGuardIds && Array.isArray(operationData.selectedGuardIds)) {
        const updatePromises = operationData.selectedGuardIds.map(guardId => 
          updateDoc(doc(db, "guards", String(guardId)), {
            jobIDs: arrayRemove(operationData.id)
          })
        );
        await Promise.all(updatePromises);
      }
      
      // Delete the operation
      await deleteDoc(doc(db, "operations", operationData.id));
      alert("Operation deleted successfully");
      setOperationData(null);
      setOperationId("");
      setOperationGuardData([]);
    } catch (error) {
      console.error("Error deleting operation:", error);
      alert("Error deleting operation");
    } finally {
      setLoading(false);
    }
  };

  // Helper function to safely convert values to display strings
  const getDisplayValue = (value) => {
    if (value === null || value === undefined) return "N/A";
    
    // Handle Firestore Timestamps
    if (value && typeof value === 'object' && typeof value.toDate === 'function') {
      try {
        return value.toDate().toLocaleString();
      } catch {
        return "N/A";
      }
    }
    
    // Handle arrays
    if (Array.isArray(value)) {
      return value.join(", ");
    }
    
    // Handle objects
    if (typeof value === 'object') {
      try {
        return JSON.stringify(value);
      } catch {
        return "[Complex Object]";
      }
    }
    
    // Handle functions
    if (typeof value === 'function') {
      return "[Function]";
    }
    
    // Handle boolean
    if (typeof value === 'boolean') {
      return value.toString();
    }
    
    // Handle numbers
    if (typeof value === 'number') {
      return value.toString();
    }
    
    // Handle strings
    return String(value);
  };

  // Card styling for content display
  const contentCardStyle = {
    backgroundColor: "rgba(15, 23, 42, 0.8)",
    padding: "30px",
    borderRadius: "16px",
    margin: "20px auto",
    maxWidth: "800px",
    border: "1px solid rgba(99, 102, 241, 0.3)",
    boxShadow: "0 8px 32px rgba(99, 102, 241, 0.2)",
    position: "relative",
    color: "#e0e7ff"
  };

  return (
    <div>
      <h1 className="title-center">Operation & User Management</h1>

      {/* Tab Buttons */}
      <div style={{ display: "flex", gap: "10px", marginBottom: "30px", justifyContent: "center" }}>
        <button
          onClick={() => setActiveTab("guard")}
          style={{
            padding: "12px 24px",
            backgroundColor: activeTab === "guard" ? "#6366f1" : "rgba(99, 102, 241, 0.2)",
            color: "#e0e7ff",
            border: "1px solid rgba(99, 102, 241, 0.3)",
            borderRadius: "8px",
            cursor: "pointer",
            fontWeight: "600",
            transition: "all 0.3s ease"
          }}
        >
          Manage Guards
        </button>
        <button
          onClick={() => setActiveTab("client")}
          style={{
            padding: "12px 24px",
            backgroundColor: activeTab === "client" ? "#6366f1" : "rgba(99, 102, 241, 0.2)",
            color: "#e0e7ff",
            border: "1px solid rgba(99, 102, 241, 0.3)",
            borderRadius: "8px",
            cursor: "pointer",
            fontWeight: "600",
            transition: "all 0.3s ease"
          }}
        >
          Manage Clients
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
          Manage Operations
        </button>
      </div>

      {/* Guard Management */}
      {activeTab === "guard" && (
        <div>
          <div style={{ marginBottom: "20px" }}>
            <h2 style={{ color: "#e0e7ff" }}>Guard Management</h2>
            <div style={{ display: "flex", gap: "10px", marginBottom: "20px" }}>
              <input
                type="text"
                placeholder="Enter Service Number"
                value={guardServiceNo}
                onChange={(e) => setGuardServiceNo(e.target.value)}
                className="input-search"
                style={{ width: "300px" }}
              />
              <button
                onClick={handleSearchGuard}
                disabled={loading}
                className="clear-filters-btn"
                style={{ backgroundColor: "#6366f1" }}
              >
                {loading ? "Searching..." : "Search"}
              </button>
            </div>
          </div>

          {guardData && (
            <div style={contentCardStyle}>
              <h3 style={{ color: "#e0e7ff", marginTop: 0, marginRight: "140px" }}>Guard Details</h3>
              <div style={{ position: "absolute", top: "15px", right: "15px", display: "flex", gap: "10px" }}>
                <button
                  onClick={() => guardEditMode ? handleUpdateGuard() : setGuardEditMode(true)}
                  disabled={loading}
                  style={{
                    padding: "8px 16px",
                    backgroundColor: guardEditMode ? "#4f46e5" : "#6366f1",
                    color: "white",
                    border: "none",
                    borderRadius: "6px",
                    cursor: "pointer"
                  }}
                >
                  {guardEditMode ? "Save" : "Edit"}
                </button>
                <button
                  onClick={() => {
                    setGuardEditMode(false);
                    setEditedGuardData(guardData);
                  }}
                  disabled={loading}
                  style={{
                    padding: "8px 16px",
                    backgroundColor: "#3b82f6",
                    color: "white",
                    border: "none",
                    borderRadius: "6px",
                    cursor: "pointer"
                  }}
                >
                  {guardEditMode ? "Cancel" : "✕"}
                </button>
              </div>

              {Object.keys(guardData).filter(key => key !== 'id').map(key => {
                const value = guardData[key];
                const displayValue = getDisplayValue(value);
                
                return (
                  <div key={key} style={{ marginBottom: "10px" }}>
                    <strong>{key.charAt(0).toUpperCase() + key.slice(1)}:</strong>
                    {guardEditMode ? (
                      <input
                        type="text"
                        value={editedGuardData[key] || ""}
                        onChange={(e) => setEditedGuardData({ ...editedGuardData, [key]: e.target.value })}
                        style={{ marginLeft: "10px", padding: "5px", width: "250px", backgroundColor: "rgba(99, 102, 241, 0.1)", border: "1px solid rgba(99, 102, 241, 0.3)", borderRadius: "4px", color: "#e0e7ff" }}
                      />
                    ) : (
                      <span style={{ marginLeft: "10px" }}>{displayValue}</span>
                    )}
                  </div>
                );
              })}

              <div style={{ marginTop: "20px", display: "flex", gap: "10px" }}>
                <button
                  onClick={handleDeleteGuard}
                  disabled={loading}
                  style={{
                    padding: "10px 20px",
                    backgroundColor: "#dc2626",
                    color: "white",
                    border: "none",
                    borderRadius: "6px",
                    cursor: "pointer",
                    fontWeight: "600"
                  }}
                >
                  Delete Guard
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Client Management */}
      {activeTab === "client" && (
        <div>
          <div style={{ marginBottom: "20px" }}>
            <h2 style={{ color: "#e0e7ff" }}>Client Management</h2>
            <div style={{ display: "flex", gap: "10px", marginBottom: "20px" }}>
              <input
                type="text"
                placeholder="Enter NIC Number"
                value={clientNic}
                onChange={(e) => setClientNic(e.target.value)}
                className="input-search"
                style={{ width: "300px" }}
              />
              <button
                onClick={handleSearchClient}
                disabled={loading}
                className="clear-filters-btn"
                style={{ backgroundColor: "#6366f1" }}
              >
                {loading ? "Searching..." : "Search"}
              </button>
            </div>
          </div>

          {clientData && (
            <div style={contentCardStyle}>
              <h3 style={{ color: "#e0e7ff", marginTop: 0, marginRight: "140px" }}>Client Details</h3>
              <div style={{ position: "absolute", top: "15px", right: "15px", display: "flex", gap: "10px" }}>
                <button
                  onClick={() => clientEditMode ? handleUpdateClient() : setClientEditMode(true)}
                  disabled={loading}
                  style={{
                    padding: "8px 16px",
                    backgroundColor: clientEditMode ? "#4f46e5" : "#6366f1",
                    color: "white",
                    border: "none",
                    borderRadius: "6px",
                    cursor: "pointer"
                  }}
                >
                  {clientEditMode ? "Save" : "Edit"}
                </button>
                <button
                  onClick={() => {
                    setClientEditMode(false);
                    setEditedClientData(clientData);
                  }}
                  disabled={loading}
                  style={{
                    padding: "8px 16px",
                    backgroundColor: "#3b82f6",
                    color: "white",
                    border: "none",
                    borderRadius: "6px",
                    cursor: "pointer"
                  }}
                >
                  {clientEditMode ? "Cancel" : "✕"}
                </button>
              </div>

              {Object.keys(clientData).filter(key => !['id', 'paymentHistory'].includes(key)).map(key => {
                const value = clientData[key];
                const displayValue = getDisplayValue(value);
                
                return (
                  <div key={key} style={{ marginBottom: "10px" }}>
                    <strong>{key.charAt(0).toUpperCase() + key.slice(1)}:</strong>
                    {clientEditMode ? (
                      <input
                        type="text"
                        value={editedClientData[key] || ""}
                        onChange={(e) => setEditedClientData({ ...editedClientData, [key]: e.target.value })}
                        style={{ marginLeft: "10px", padding: "5px", width: "250px", backgroundColor: "rgba(99, 102, 241, 0.1)", border: "1px solid rgba(99, 102, 241, 0.3)", borderRadius: "4px", color: "#e0e7ff" }}
                      />
                    ) : (
                      <span style={{ marginLeft: "10px" }}>{displayValue}</span>
                    )}
                  </div>
                );
              })}

              <div style={{ marginTop: "20px" }}>
                <strong>Operation IDs:</strong>
                <span style={{ marginLeft: "10px" }}>
                  {clientOperationIds.length > 0 ? clientOperationIds.join(", ") : "None"}
                </span>
              </div>

              <div style={{ marginTop: "10px" }}>
                <strong>Payment IDs:</strong>
                <span style={{ marginLeft: "10px" }}>
                  {clientPaymentIds.length > 0 ? clientPaymentIds.join(", ") : "None"}
                </span>
              </div>

              <div style={{ marginTop: "20px", display: "flex", gap: "10px" }}>
                <button
                  onClick={handleDeleteClient}
                  disabled={loading}
                  style={{
                    padding: "10px 20px",
                    backgroundColor: "#dc2626",
                    color: "white",
                    border: "none",
                    borderRadius: "6px",
                    cursor: "pointer",
                    fontWeight: "600"
                  }}
                >
                  Delete Client
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Operation Management */}
      {activeTab === "operation" && (
        <div>
          <div style={{ marginBottom: "20px" }}>
            <h2 style={{ color: "#e0e7ff" }}>Operation Management</h2>
            <div style={{ display: "flex", gap: "10px", marginBottom: "20px" }}>
              <input
                type="text"
                placeholder="Enter Operation ID"
                value={operationId}
                onChange={(e) => setOperationId(e.target.value)}
                className="input-search"
                style={{ width: "300px" }}
              />
              <button
                onClick={handleSearchOperation}
                disabled={loading}
                className="clear-filters-btn"
                style={{ backgroundColor: "#6366f1" }}
              >
                {loading ? "Searching..." : "Search"}
              </button>
            </div>
          </div>

          {operationData && (
            <div style={contentCardStyle}>
              <h3 style={{ color: "#e0e7ff", marginTop: 0, marginRight: "140px" }}>Operation Details</h3>
              <div style={{ position: "absolute", top: "15px", right: "15px", display: "flex", gap: "10px" }}>
                <button
                  onClick={() => operationEditMode ? handleUpdateOperation() : setOperationEditMode(true)}
                  disabled={loading}
                  style={{
                    padding: "8px 16px",
                    backgroundColor: operationEditMode ? "#4f46e5" : "#6366f1",
                    color: "white",
                    border: "none",
                    borderRadius: "6px",
                    cursor: "pointer"
                  }}
                >
                  {operationEditMode ? "Save" : "Edit"}
                </button>
                <button
                  onClick={() => {
                    setOperationEditMode(false);
                    setEditedOperationData(operationData);
                  }}
                  disabled={loading}
                  style={{
                    padding: "8px 16px",
                    backgroundColor: "#3b82f6",
                    color: "white",
                    border: "none",
                    borderRadius: "6px",
                    cursor: "pointer"
                  }}
                >
                  {operationEditMode ? "Cancel" : "✕"}
                </button>
              </div>

              {Object.keys(operationData).filter(key => !['id', 'userId', 'selectedGuardIds', 'requirements', 'checkpoints'].includes(key)).map(key => {
                const value = operationData[key];
                let displayValue;
                
                if (key === 'location' && value && typeof value === 'object') {
                  displayValue = `${value.label || 'N/A'} (${value.latitude}, ${value.longitude})`;
                } else {
                  displayValue = getDisplayValue(value);
                }
                
                return (
                  <div key={key} style={{ marginBottom: "10px" }}>
                    <strong>{key.charAt(0).toUpperCase() + key.slice(1).replace(/([A-Z])/g, ' $1')}:</strong>
                    {operationEditMode && key !== 'location' && key !== 'jobStartDate' && key !== 'jobEndDate' && key !== 'createdAt' && key !== 'updatedAt' ? (
                      <input
                        type={typeof value === 'number' ? 'number' : 'text'}
                        value={editedOperationData[key] || ""}
                        onChange={(e) => setEditedOperationData({ ...editedOperationData, [key]: typeof value === 'number' ? parseFloat(e.target.value) : e.target.value })}
                        style={{ marginLeft: "10px", padding: "5px", width: "250px", backgroundColor: "rgba(99, 102, 241, 0.1)", border: "1px solid rgba(99, 102, 241, 0.3)", borderRadius: "4px", color: "#e0e7ff" }}
                      />
                    ) : (
                      <span style={{ marginLeft: "10px" }}>{displayValue}</span>
                    )}
                  </div>
                );
              })}

              {/* Location Editing with Map */}
              <div style={{ marginTop: "20px", borderTop: "1px solid rgba(99, 102, 241, 0.3)", paddingTop: "15px" }}>
                <strong>Location:</strong>
                {operationEditMode ? (
                  <div style={{ marginLeft: "10px", marginTop: "5px" }}>
                    <input
                      type="text"
                      placeholder="Location Label"
                      value={editedOperationData.location?.label || ""}
                      onChange={(e) => setEditedOperationData({ 
                        ...editedOperationData, 
                        location: { ...editedOperationData.location, label: e.target.value }
                      })}
                      style={{ marginBottom: "10px", padding: "8px", width: "100%", maxWidth: "400px", display: "block", backgroundColor: "rgba(99, 102, 241, 0.1)", border: "1px solid rgba(99, 102, 241, 0.3)", borderRadius: "4px", color: "#e0e7ff" }}
                    />
                    <div style={{ display: "flex", gap: "10px", marginBottom: "10px", alignItems: "center" }}>
                      <input
                        type="number"
                        step="0.000001"
                        placeholder="Latitude"
                        value={editedOperationData.location?.latitude || ""}
                        onChange={(e) => setEditedOperationData({ 
                          ...editedOperationData, 
                          location: { ...editedOperationData.location, latitude: parseFloat(e.target.value) || 0 }
                        })}
                        style={{ padding: "8px", flex: 1, maxWidth: "200px", backgroundColor: "rgba(99, 102, 241, 0.1)", border: "1px solid rgba(99, 102, 241, 0.3)", borderRadius: "4px", color: "#e0e7ff" }}
                      />
                      <input
                        type="number"
                        step="0.000001"
                        placeholder="Longitude"
                        value={editedOperationData.location?.longitude || ""}
                        onChange={(e) => setEditedOperationData({ 
                          ...editedOperationData, 
                          location: { ...editedOperationData.location, longitude: parseFloat(e.target.value) || 0 }
                        })}
                        style={{ padding: "8px", flex: 1, maxWidth: "200px", backgroundColor: "rgba(99, 102, 241, 0.1)", border: "1px solid rgba(99, 102, 241, 0.3)", borderRadius: "4px", color: "#e0e7ff" }}
                      />
                      <button
                        onClick={() => setShowMapModal(true)}
                        style={{
                          padding: "8px 16px",
                          backgroundColor: "#6366f1",
                          color: "white",
                          border: "none",
                          borderRadius: "6px",
                          cursor: "pointer",
                          whiteSpace: "nowrap"
                        }}
                      >
                        Select on Map
                      </button>
                    </div>
                    {editedOperationData.location?.latitude && editedOperationData.location?.longitude && (
                      <iframe
                        width="100%"
                        height="300"
                        style={{ marginTop: "10px", border: "1px solid rgba(99, 102, 241, 0.3)", borderRadius: "8px" }}
                        loading="lazy"
                        allowFullScreen
                        referrerPolicy="no-referrer-when-downgrade"
                        src={`https://www.google.com/maps/embed/v1/place?key=${import.meta.env.VITE_GOOGLE_MAPS_API_KEY || import.meta.env.VITE_GOOGLE_API_KEY || ''}&q=${editedOperationData.location.latitude},${editedOperationData.location.longitude}&zoom=15`}
                      />
                    )}
                  </div>
                ) : (
                  <div style={{ marginLeft: "10px" }}>
                    <div>Label: {operationData.location?.label || "N/A"}</div>
                    <div>Latitude: {operationData.location?.latitude || "N/A"}</div>
                    <div>Longitude: {operationData.location?.longitude || "N/A"}</div>
                    {operationData.location?.latitude && operationData.location?.longitude && (
                      <iframe
                        width="100%"
                        height="300"
                        style={{ marginTop: "10px", border: "1px solid rgba(99, 102, 241, 0.3)", borderRadius: "8px" }}
                        loading="lazy"
                        allowFullScreen
                        referrerPolicy="no-referrer-when-downgrade"
                        src={`https://www.google.com/maps/embed/v1/place?key=${import.meta.env.VITE_GOOGLE_MAPS_API_KEY || import.meta.env.VITE_GOOGLE_API_KEY || ''}&q=${operationData.location.latitude},${operationData.location.longitude}&zoom=15`}
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Guard Management */}
              <div style={{ marginTop: "20px", borderTop: "1px solid rgba(99, 102, 241, 0.3)", paddingTop: "15px" }}>
                <strong>Guards:</strong>
                <div style={{ marginLeft: "10px", marginTop: "5px" }}>
                  {operationGuardData.length > 0 ? (
                    operationGuardData.map((guard, idx) => (
                      <div key={idx} style={{ 
                        display: "flex", 
                        alignItems: "center", 
                        gap: "10px", 
                        marginBottom: "5px",
                        padding: "5px",
                        backgroundColor: "rgba(99, 102, 241, 0.1)",
                        borderRadius: "4px"
                      }}>
                        <span>{guard.name} (Service No: {guard.serviceNo})</span>
                        {operationEditMode && (
                          <button
                            onClick={() => handleRemoveGuardFromOperation(guard.id)}
                            disabled={loading}
                            style={{
                              padding: "4px 8px",
                              backgroundColor: "#dc2626",
                              color: "white",
                              border: "none",
                              borderRadius: "4px",
                              cursor: "pointer",
                              fontSize: "12px"
                            }}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    ))
                  ) : (
                    <span>No guards assigned</span>
                  )}
                  
                  {operationEditMode && (
                    <div style={{ marginTop: "10px", display: "flex", gap: "10px" }}>
                      <input
                        type="text"
                        placeholder="Enter Guard ID"
                        value={newGuardId}
                        onChange={(e) => setNewGuardId(e.target.value)}
                        style={{ padding: "5px", width: "200px", backgroundColor: "rgba(99, 102, 241, 0.1)", border: "1px solid rgba(99, 102, 241, 0.3)", borderRadius: "4px", color: "#e0e7ff" }}
                      />
                      <button
                        onClick={handleAddGuardToOperation}
                        disabled={loading}
                        style={{
                          padding: "5px 12px",
                          backgroundColor: "#10b981",
                          color: "white",
                          border: "none",
                          borderRadius: "4px",
                          cursor: "pointer"
                        }}
                      >
                        Add Guard
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div style={{ marginTop: "20px", display: "flex", gap: "10px" }}>
                <button
                  onClick={handleDeleteOperation}
                  disabled={loading}
                  style={{
                    padding: "10px 20px",
                    backgroundColor: "#dc2626",
                    color: "white",
                    border: "none",
                    borderRadius: "6px",
                    cursor: "pointer",
                    fontWeight: "600"
                  }}
                >
                  Delete Operation
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      
      {/* Map Modal */}
      {showMapModal && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '20px'
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowMapModal(false);
            }
          }}
        >
          <div
            style={{
              backgroundColor: 'rgba(15, 23, 42, 0.95)',
              borderRadius: '16px',
              border: '1px solid rgba(99, 102, 241, 0.3)',
              width: '100%',
              maxWidth: '900px',
              height: '80vh',
              position: 'relative',
              display: 'flex',
              flexDirection: 'column'
            }}
          >
            <div
              style={{
                padding: '20px',
                borderBottom: '1px solid rgba(99, 102, 241, 0.3)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <h2 style={{ color: '#e0e7ff', margin: 0 }}>Select Location</h2>
              <button
                onClick={() => setShowMapModal(false)}
                style={{
                  background: 'transparent',
                  border: '1px solid rgba(99, 102, 241, 0.3)',
                  borderRadius: '8px',
                  color: '#e0e7ff',
                  cursor: 'pointer',
                  padding: '8px 16px',
                  fontSize: '16px'
                }}
              >
                Close
              </button>
            </div>
            <div style={{ flex: 1, position: 'relative' }}>
              <Map
                initialLat={editedOperationData.location?.latitude}
                initialLng={editedOperationData.location?.longitude}
                onSelect={(location) => {
                  setEditedOperationData({
                    ...editedOperationData,
                    location: {
                      ...editedOperationData.location,
                      latitude: location.lat,
                      longitude: location.lng
                    }
                  });
                  setShowMapModal(false);
                }}
                searchCountries="lk"
                searchLanguage="en"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Settings;
