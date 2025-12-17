import React, { useState, useEffect } from "react";
import { collection, getDocs, doc, getDoc } from "firebase/firestore";
import { db } from "./firebase";
import Pagination from "@mui/material/Pagination";
import Stack from "@mui/material/Stack";
import Shimmer from "./components/Shimmer.jsx";
import "./layout.css";

function Ongoing() {
  const [operations, setOperations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedOperation, setSelectedOperation] = useState(null);
  const [page, setPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState("");
  const rowsPerPage = 10;

  useEffect(() => {
    const fetchOngoingOperations = async () => {
      try {
        setLoading(true);
        
        // Get all operations
        const operationsSnapshot = await getDocs(collection(db, "operations"));
        const now = new Date();
        
        // Filter operations where current date is between start and end date
        const ongoingOps = [];
        
        for (const docSnap of operationsSnapshot.docs) {
          const operationData = {
            id: docSnap.id,
            ...docSnap.data()
          };
          
          // Check if operation is ongoing
          const startDate = operationData.jobStartDate?.toDate();
          const endDate = operationData.jobEndDate?.toDate();
          
          if (startDate && endDate && now >= startDate && now <= endDate) {
            // Fetch user details
            try {
              const userDoc = await getDoc(doc(db, "users", operationData.userId));
              if (userDoc.exists()) {
                operationData.userNicNumber = userDoc.data().nicNumber || "N/A";
                operationData.userName = userDoc.data().name || "N/A";
              } else {
                operationData.userNicNumber = "N/A";
                operationData.userName = "N/A";
              }
            } catch (error) {
              console.error(`Error fetching user ${operationData.userId}:`, error);
              operationData.userNicNumber = "N/A";
              operationData.userName = "N/A";
            }
            
            // Fetch guard details
            const guardServiceNumbers = [];
            if (operationData.selectedGuardIds && Array.isArray(operationData.selectedGuardIds)) {
              for (const guardId of operationData.selectedGuardIds) {
                try {
                  const guardDoc = await getDoc(doc(db, "guards", String(guardId)));
                  if (guardDoc.exists()) {
                    guardServiceNumbers.push(guardDoc.data().serviceNo || guardId);
                  } else {
                    guardServiceNumbers.push(guardId);
                  }
                } catch (error) {
                  console.error(`Error fetching guard ${guardId}:`, error);
                  guardServiceNumbers.push(guardId);
                }
              }
            }
            operationData.guardServiceNumbers = guardServiceNumbers;
            
            ongoingOps.push(operationData);
          }
        }
        
        setOperations(ongoingOps);
      } catch (error) {
        console.error("Error fetching operations:", error);
      } finally {
        setLoading(false);
      }
    };
    
    fetchOngoingOperations();
    
    // Refresh every minute to update ongoing status
    const intervalId = setInterval(fetchOngoingOperations, 60000);
    return () => clearInterval(intervalId);
  }, []);

  // Filter operations based on search
  const filteredOperations = operations.filter((op) => {
    if (!searchTerm) return true;
    
    const searchLower = searchTerm.toLowerCase();
    return (
      op.id.toLowerCase().includes(searchLower) ||
      op.userNicNumber?.toLowerCase().includes(searchLower) ||
      op.userName?.toLowerCase().includes(searchLower) ||
      op.guardServiceNumbers?.some(sn => String(sn).toLowerCase().includes(searchLower))
    );
  });

  // Paginate filtered results
  const startIndex = (page - 1) * rowsPerPage;
  const paginatedOperations = filteredOperations.slice(startIndex, startIndex + rowsPerPage);
  const pageCount = Math.max(1, Math.ceil(filteredOperations.length / rowsPerPage));

  // Handle row click to show details
  const handleRowClick = (operation) => {
    setSelectedOperation(operation);
  };

  // Close details view
  const handleCloseDetails = () => {
    setSelectedOperation(null);
  };

  // Format date helper
  const formatDate = (timestamp) => {
    if (!timestamp) return "N/A";
    try {
      return timestamp.toDate ? timestamp.toDate().toLocaleString() : new Date(timestamp).toLocaleString();
    } catch {
      return "N/A";
    }
  };

  return (
    <div>
      <h1 className="title-center">Operations In-Progress</h1>

      {/* Search Bar */}
      <div className="search-bar">
        <input
          type="text"
          placeholder="Search by Operation ID, NIC, or Service Number..."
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

      {/* Operations List */}
      {loading ? (
        <Shimmer type="table" />
      ) : filteredOperations.length > 0 ? (
        <>
          <table className="guards-table">
            <thead>
              <tr>
                <th>Operation ID</th>
                <th>User NIC Number</th>
                <th>Guard Service Number(s)</th>
              </tr>
            </thead>
            <tbody>
              {paginatedOperations.map((operation) => (
                <tr 
                  key={operation.id} 
                  onClick={() => handleRowClick(operation)} 
                  style={{ cursor: "pointer" }}
                >
                  <td>{operation.id}</td>
                  <td>{operation.userNicNumber || "N/A"}</td>
                  <td>{operation.guardServiceNumbers?.join(", ") || "N/A"}</td>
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
          No ongoing operations found.
        </p>
      )}

      {/* Details Modal */}
      {selectedOperation && (
        <div className="details-modal" onClick={handleCloseDetails}>
          <div className="details-content" onClick={(e) => e.stopPropagation()}>
            <button className="close-button" onClick={handleCloseDetails}>
              ✕
            </button>
            <h2 style={{ marginTop: 0, color: "#e0e7ff" }}>Operation Details</h2>
            
            <div style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
              <p><strong>Operation ID:</strong> {selectedOperation.id}</p>
              <p><strong>User Name:</strong> {selectedOperation.userName || "N/A"}</p>
              <p><strong>User NIC Number:</strong> {selectedOperation.userNicNumber || "N/A"}</p>
              <p><strong>Guard Service Numbers:</strong> {selectedOperation.guardServiceNumbers?.join(", ") || "N/A"}</p>
              <p><strong>Start Date:</strong> {formatDate(selectedOperation.jobStartDate)}</p>
              <p><strong>End Date:</strong> {formatDate(selectedOperation.jobEndDate)}</p>
              <p><strong>Type of Service:</strong> {selectedOperation.typeOfService || "N/A"}</p>
              <p><strong>Time Package:</strong> {selectedOperation.timePackage || "N/A"}</p>
              <p><strong>District:</strong> {selectedOperation.district || "N/A"}</p>
              <p><strong>Location Label:</strong> {selectedOperation.location?.label || "N/A"}</p>
              <p><strong>Location:</strong> {selectedOperation.location?.latitude && selectedOperation.location?.longitude 
                ? `${selectedOperation.location.latitude.toFixed(6)}, ${selectedOperation.location.longitude.toFixed(6)}`
                : "N/A"}</p>
              <p><strong>Routing Patrol:</strong> {selectedOperation.routingPatrol ? "Yes" : "No"}</p>
              <p><strong>Status:</strong> {selectedOperation.status || "N/A"}</p>
              
              {selectedOperation.requirements && (
                <>
                  <p><strong>Armed/Unarmed:</strong> {selectedOperation.requirements.armedOrUnarmed || "N/A"}</p>
                  <p><strong>Weapon Type:</strong> {selectedOperation.requirements.weaponType || "N/A"}</p>
                  <p><strong>Background:</strong> {selectedOperation.requirements.backgroundOfGuard || "N/A"}</p>
                  <p><strong>Gender:</strong> {selectedOperation.requirements.gender || "N/A"}</p>
                  <p><strong>Wellness:</strong> {selectedOperation.requirements.wellness || "N/A"}</p>
                  <p><strong>Experience:</strong> {selectedOperation.requirements.experience || "N/A"}</p>
                  <p><strong>Age:</strong> {selectedOperation.requirements.age || "N/A"}</p>
                  <p><strong>Outfit Type:</strong> {selectedOperation.requirements.outfitType || "N/A"}</p>
                  <p><strong>Language:</strong> {selectedOperation.requirements.languageReference || "N/A"}</p>
                  <p><strong>Smoking/Alcohol Free:</strong> {selectedOperation.requirements.smokingAlcoholFree || "N/A"}</p>
                  <p><strong>Number of Guards:</strong> {selectedOperation.requirements.numberOfGuards || "N/A"}</p>
                </>
              )}
              
              <p><strong>Total Fee:</strong> {selectedOperation.totalFee ? `Rs. ${selectedOperation.totalFee.toFixed(2)}` : "N/A"}</p>
              
              {selectedOperation.checkpoints && selectedOperation.checkpoints.length > 0 && (
                <div>
                  <p><strong>Checkpoints:</strong></p>
                  <ul style={{ marginLeft: "20px", padding: 0 }}>
                    {selectedOperation.checkpoints.map((cp, idx) => (
                      <li key={idx} style={{ marginBottom: "5px" }}>
                        {cp?.label || `Point ${idx + 1}`}: {cp?.lat && cp?.lng ? `${cp.lat}, ${cp.lng}` : "N/A"}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Ongoing;
