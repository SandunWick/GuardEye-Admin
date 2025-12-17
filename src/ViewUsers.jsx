import React, { useState, useEffect } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "./firebase";
import SelectCompat from "./components/SelectCompat";
import Pagination from "@mui/material/Pagination";
import Stack from "@mui/material/Stack";
import Shimmer from "./components/Shimmer";

function ViewClients() {
  const [clients, setClients] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const rowsPerPage = 10;
  
  // Column-specific search terms
  const [columnFilters, setColumnFilters] = useState({
    name: "",
    email: "",
    status: "",
    nicNumber: "",
    mobile: "",
    city: ""
  });

  useEffect(() => {
    const fetchClients = async () => {
      try {
        const querySnapshot = await getDocs(collection(db, "users"));
        const clientsData = querySnapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));
        setClients(clientsData);
      } catch (error) {
        console.error("Error fetching clients:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchClients();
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
      email: "",
      status: "",
      nicNumber: "",
      mobile: "",
      city: ""
    });
    setSearchTerm("");
  };

  // Reset to first page on filter/search change
  useEffect(() => {
    setPage(1);
  }, [searchTerm, columnFilters]);

  // Filter clients based on all search criteria
  const filteredClients = clients.filter((client) => {
    // Global search term (searches across all fields)
    const globalSearch = searchTerm === "" || 
      Object.values(client).some(value => 
        value && value.toString().toLowerCase().includes(searchTerm.toLowerCase())
      );

    // Column-specific filters
    const columnFilterMatch = Object.entries(columnFilters).every(([column, filterValue]) => {
      if (!filterValue) return true; // No filter applied to this column
      
      const clientValue = column === 'status' ? (client.status || 'Unregistered') : client[column];
      if (!clientValue) return false;
      
      // Handle string fields; for status use exact match to avoid "Registered" matching "Unregistered"
      if (column === 'status') {
        return clientValue.toString().toLowerCase() === filterValue.toLowerCase();
      }
      return clientValue.toString().toLowerCase().includes(filterValue.toLowerCase());
    });

    return globalSearch && columnFilterMatch;
  });

  // Paginate filtered results
  const startIndex = (page - 1) * rowsPerPage;
  const paginatedClients = filteredClients.slice(startIndex, startIndex + rowsPerPage);
  const pageCount = Math.max(1, Math.ceil(filteredClients.length / rowsPerPage));

  return (
    <div>
      <h1 className="title-center">Clients</h1>
      
     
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

      {loading ? (
        <Shimmer type="table" columns={6} />
      ) : filteredClients.length > 0 ? (
        <>
          <table className="clients-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Status</th>
                <th>NIC Number</th>
                <th>Mobile</th>
                <th>City</th>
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
                    placeholder="Filter by email..."
                    value={columnFilters.email}
                    onChange={(e) => handleColumnFilterChange('email', e.target.value)}
                    className="column-filter-input"
                  />
                </th>
                <th>
                  <SelectCompat
                    value={columnFilters.status}
                    onChange={(e) => handleColumnFilterChange('status', e.target.value)}
                    className="column-filter-select"
                  >
                    <option value="">All</option>
                    <option value="Registered">Registered</option>
                    <option value="Unregistered">Unregistered</option>
                  </SelectCompat>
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
                  <input
                    type="text"
                    placeholder="Filter by mobile..."
                    value={columnFilters.mobile}
                    onChange={(e) => handleColumnFilterChange('mobile', e.target.value)}
                    className="column-filter-input"
                  />
                </th>
                <th>
                  <input
                    type="text"
                    placeholder="Filter by city..."
                    value={columnFilters.city}
                    onChange={(e) => handleColumnFilterChange('city', e.target.value)}
                    className="column-filter-input"
                  />
                </th>
              </tr>
            </thead>
            <tbody>
              {paginatedClients.map((client) => (
                <tr key={client.id}>
                  <td>{client.name || "N/A"}</td>
                  <td>{client.email || "N/A"}</td>
                  <td>{client.status || "Unregistered"}</td>
                  <td>{client.nicNumber || "N/A"}</td>
                  <td>{client.mobile || "N/A"}</td>
                  <td>{client.city || "N/A"}</td>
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
        <p>No clients found.</p>
      )}
    </div>
  );
}

export default ViewClients;