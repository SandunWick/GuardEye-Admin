import React, { useState, useEffect } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "./firebase"; 
import SelectCompat from "./components/SelectCompat";
import Pagination from "@mui/material/Pagination";
import Stack from "@mui/material/Stack";
import Shimmer from "./components/Shimmer";

function ViewGuards() {
  const [guards, setGuards] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedGuard, setSelectedGuard] = useState(null);
  const [showMedicalReport, setShowMedicalReport] = useState(false);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const rowsPerPage = 10;
  
  // Column-specific search terms
  const [columnFilters, setColumnFilters] = useState({
    name: "",
    serviceNo: "",
    nicNumber: "",
    gender: ""
  });

  // Fetch guards from Firestore
  useEffect(() => {
    const fetchGuards = async () => {
      try {
        const querySnapshot = await getDocs(collection(db, "guards"));
        const guardsData = querySnapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));
        setGuards(guardsData);
      } catch (error) {
        console.error("Error fetching guards:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchGuards();
  }, []);

  // Handle column filter changes
  const handleColumnFilterChange = (column, value) => {
    setColumnFilters(prev => ({
      ...prev,
      [column]: value
    }));
  };

  // Clear all filters
  const clearAllFilters = () => {
    setColumnFilters({
      name: "",
      serviceNo: "",
      nicNumber: "",
      gender: ""
    });
    setSearchTerm("");
  };

  // Reset to first page on filter/search change
  useEffect(() => {
    setPage(1);
  }, [searchTerm, columnFilters]);

  // Filter guards based on all search criteria
  const filteredGuards = guards.filter((guard) => {
    // Global search term (searches across all fields)
    const globalSearch = searchTerm === "" || 
      Object.values(guard).some(value => 
        value && value.toString().toLowerCase().includes(searchTerm.toLowerCase())
      );

    // Column-specific filters
    const columnFilterMatch = Object.entries(columnFilters).every(([column, filterValue]) => {
      if (!filterValue) return true; 
      
      const guardValue = guard[column];
      if (!guardValue) return false;
      
      // Handle array fields (languages, serviceType)
      if (Array.isArray(guardValue)) {
        return guardValue.some(item => 
          item.toString().toLowerCase().includes(filterValue.toLowerCase())
        );
      }
      
      // Handle string fields
      return guardValue.toString().toLowerCase().includes(filterValue.toLowerCase());
    });

    return globalSearch && columnFilterMatch;
  });

  // Paginate filtered results
  const startIndex = (page - 1) * rowsPerPage;
  const paginatedGuards = filteredGuards.slice(startIndex, startIndex + rowsPerPage);
  const pageCount = Math.max(1, Math.ceil(filteredGuards.length / rowsPerPage));

  // Handle row click to show full details
  const handleRowClick = (guard) => {
    setSelectedGuard(guard);
    setShowMedicalReport(false); // Reset medical report visibility when viewing new guard
  };

  // Close details view
  const handleCloseDetails = () => {
    setSelectedGuard(null);
    setShowMedicalReport(false); // Reset medical report visibility when closing details
  };

  return (
    <div>
      <h1 className="title-center">Guards</h1>

      {/* Global Search Bar */}
      <div className="search-bar">
        <input
          type="text"
          placeholder="Search across all fields..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="input-search"
        />
        <button 
          onClick={clearAllFilters}
          className="clear-filters-btn"
          title="Clear all filters"
        >
          Clear All
        </button>
      </div>

      {/* Guards List */}
      {loading ? (
        <Shimmer type="table" columns={4} />
      ) : filteredGuards.length > 0 ? (
        <>
          <table className="guards-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Service Number</th>
                <th>NIC Number</th>
                <th>Gender</th>
              </tr>
              <tr className="filter-row">
                <th>
                  <input
                    type="text"
                    placeholder="Filter by name..."
                    value={columnFilters.name}
                    onChange={(e) => handleColumnFilterChange('name', e.target.value)}
                    className="column-filter-input"
                  />
                </th>
                <th>
                  <input
                    type="text"
                    placeholder="Filter by service no..."
                    value={columnFilters.serviceNo}
                    onChange={(e) => handleColumnFilterChange('serviceNo', e.target.value)}
                    className="column-filter-input"
                  />
                </th>
                <th>
                  <input
                    type="text"
                    placeholder="Filter by NIC..."
                    value={columnFilters.nicNumber}
                    onChange={(e) => handleColumnFilterChange('nicNumber', e.target.value)}
                    className="column-filter-input"
                  />
                </th>
                <th>
                  <SelectCompat
                    value={columnFilters.gender}
                    onChange={(e) => handleColumnFilterChange('gender', e.target.value)}
                    className="column-filter-select"
                  >
                    <option value="">All</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                  </SelectCompat>
                </th>
              </tr>
            </thead>
            <tbody>
              {paginatedGuards.map((guard) => (
                <tr key={guard.id} onClick={() => handleRowClick(guard)} style={{ cursor: "pointer" }}>
                  <td>{guard.name || "N/A"}</td>
                  <td>{guard.serviceNo || "N/A"}</td>
                  <td>{guard.nicNumber || "N/A"}</td>
                  <td>{guard.gender || "N/A"}</td>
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
        <p>No guards found.</p>
      )}

      {/* Full Details Modal */}
      {selectedGuard && (
        <div className="details-modal" onClick={handleCloseDetails}>
          <div className="details-content" onClick={(e) => e.stopPropagation()}>
            <button className="close-button" onClick={handleCloseDetails}>
              X
            </button>
            <h2>Guard Details</h2>
           
            <p><strong>Name:</strong> {selectedGuard.name || "N/A"}</p>
            <p><strong>Service Number:</strong> {selectedGuard.serviceNo || "N/A"}</p>
            <p><strong>NIC Number:</strong> {selectedGuard.nicNumber || "N/A"}</p>
            <p><strong>Contact Number:</strong> {selectedGuard.contactNo || "N/A"}</p>
            <p><strong>Gender:</strong> {selectedGuard.gender || "N/A"}</p>
            <p><strong>Birthday:</strong> {selectedGuard.birthday || "N/A"}</p>
            <p><strong>Languages:</strong> {selectedGuard.languages?.join(", ") || "N/A"}</p>
            <p><strong>Religion:</strong> {selectedGuard.religion || "N/A"}</p>
            <p><strong>Wellness:</strong> {selectedGuard.fitness || "N/A"}</p>
            <p><strong>Recent Resignation:</strong> {selectedGuard.background || "N/A"}</p>
            <p><strong>Smoke Alcohol Free:</strong> {selectedGuard.smokeAlkoholFree || "N/A"}</p>
            <p><strong>Service Types:</strong> {selectedGuard.serviceType?.join(", ") || "N/A"}</p>
            <p><strong>Experience (years):</strong> {selectedGuard.experience || "N/A"}</p>
            <p><strong>Job Zone:</strong> {selectedGuard.jobZone || "N/A"}</p>
            <p><strong>Address:</strong> {selectedGuard.address || "N/A"}</p>
            <p><strong>Medical Report Status:</strong> {selectedGuard.medical || "N/A"}</p>
            <div style={{ marginTop: '10px', marginBottom: '10px' }}>
              <strong>Medical Report File:</strong> {
                selectedGuard.medicalReportFileName ? (
                  <div style={{ marginTop: '10px' }}>
                    <button
                      onClick={() => setShowMedicalReport(!showMedicalReport)}
                      style={{
                        padding: '8px 16px',
                        backgroundColor: showMedicalReport ? '#dc3545' : '#007bff',
                        color: 'white',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '14px',
                        fontWeight: '500'
                      }}
                    >
                      {showMedicalReport ? 'Hide Medical Report' : 'View Medical Report'}
                    </button>
                    {showMedicalReport && (
                      <div style={{ marginTop: '15px' }}>
                        <div style={{ marginBottom: '10px' }}>
                          <strong>File Name:</strong> {selectedGuard.medicalReportFileName || "N/A"}
                        </div>
                        {selectedGuard.medicalReportFileName.toLowerCase().endsWith('.pdf') ? (
                          <div>
                            <iframe
                              src={`http://localhost:5000/api/medical-report/${selectedGuard.medicalReportFileName}`}
                              style={{
                                width: '100%',
                                height: '600px',
                                border: '1px solid #ccc',
                                borderRadius: '4px'
                              }}
                              title="Medical Report PDF"
                            />
                            <div style={{ marginTop: '10px' }}>
                              <a
                                href={`http://localhost:5000/api/medical-report/${selectedGuard.medicalReportFileName}`}
                                download={selectedGuard.medicalReportFileName}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                  color: '#0066cc',
                                  textDecoration: 'underline',
                                  padding: '8px 16px',
                                  border: '1px solid #0066cc',
                                  borderRadius: '4px',
                                  display: 'inline-block',
                                  marginTop: '10px'
                                }}
                              >
                                Download PDF
                              </a>
                            </div>
                          </div>
                        ) : (
                          <div>
                            <img
                              src={`http://localhost:5000/api/medical-report/${selectedGuard.medicalReportFileName}`}
                              alt="Medical Report"
                              style={{
                                maxWidth: '100%',
                                maxHeight: '600px',
                                border: '1px solid #ccc',
                                borderRadius: '4px',
                                marginTop: '10px'
                              }}
                            />
                            <div style={{ marginTop: '10px' }}>
                              <a
                                href={`http://localhost:5000/api/medical-report/${selectedGuard.medicalReportFileName}`}
                                download={selectedGuard.medicalReportFileName}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                  color: '#0066cc',
                                  textDecoration: 'underline',
                                  padding: '8px 16px',
                                  border: '1px solid #0066cc',
                                  borderRadius: '4px',
                                  display: 'inline-block',
                                  marginTop: '10px'
                                }}
                              >
                                Download Image
                              </a>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : "N/A"
              }
            </div>
            <p><strong>Police Report:</strong> {selectedGuard.police || "N/A"}</p>
            <p><strong>Gramaniladhari Certificate:</strong> {selectedGuard.gramaniladari || "N/A"}</p>
            <p><strong>Job Count:</strong> {selectedGuard.jobCount || "N/A"}</p>
            <p><strong>Rating:</strong> {selectedGuard.rating || "N/A"}</p>
            <p><strong>OCR Verified:</strong> {selectedGuard.ocrVerified !== undefined ? (selectedGuard.ocrVerified ? "Yes" : "No") : "N/A"}</p>
            <p><strong>Manual Override:</strong> {selectedGuard.manualOverride !== undefined ? (selectedGuard.manualOverride ? "Yes" : "No") : "N/A"}</p>
            <p><strong>Is Duplicate NIC:</strong> {selectedGuard.isDuplicateNIC !== undefined ? (selectedGuard.isDuplicateNIC ? "Yes" : "No") : "N/A"}</p>
            <p><strong>Duplicate NIC Service No:</strong> {selectedGuard.duplicateNICServiceNo || "N/A"}</p>
            <p><strong>Duplicate NIC Name:</strong> {selectedGuard.duplicateNICName || "N/A"}</p>
          </div>
        </div>
      )}
    </div>
  );
}

export default ViewGuards;
