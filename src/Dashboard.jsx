import React, { useState, useEffect, useCallback } from "react";
import { collection, getDocs, doc, getDoc } from "firebase/firestore";
import { db } from "./firebase";
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from "recharts";
import Map from "./components/Map.jsx";
import Shimmer from "./components/Shimmer.jsx";
import "./layout.css";

// Define colors for guard statuses - Night-friendly, low contrast, matching blue theme
const COLORS = {
  'Assigned': '#60a5fa',      // Soft blue
  'Unassigned': '#818cf8',    // Soft indigo
  'Started': '#60a5fa',       // Soft blue
  'Not Started': '#a78bfa',   // Soft purple
};

const RADIAN = Math.PI / 180;

const renderCustomizedLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }) => {
  if (!percent || percent === 0 || !isFinite(percent)) return null;
  
  const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);

  return (
    <text x={x} y={y} fill="white" textAnchor={x > cx ? 'start' : 'end'} dominantBaseline="central" fontSize={14} fontWeight="bold">
      {`${(percent * 100).toFixed(0)}%`}
    </text>
  );
};

// Separate Clock component to prevent re-rendering the entire Dashboard every second
const Clock = () => {
  const [currentTime, setCurrentTime] = useState(new Date().toLocaleTimeString());

  useEffect(() => {
    const updateTime = () => {
      setCurrentTime(new Date().toLocaleTimeString());
    };

    const intervalId = setInterval(updateTime, 1000);
    return () => clearInterval(intervalId);
  }, []);
  
  return <h1 className="blinking-clock">{currentTime}</h1>;
};

const OperationDetails = ({ operation }) => {
  const [guardDetails, setGuardDetails] = useState([]);
  const [loadingGuards, setLoadingGuards] = useState(true);

  useEffect(() => {
    const fetchGuards = async () => {
      if (!operation.guardIds || operation.guardIds.length === 0) {
        setLoadingGuards(false);
        return;
      }

      try {
        const guardPromises = operation.guardIds.map(async (guardId) => {
          try {
            const guardDoc = await getDoc(doc(db, "guards", String(guardId)));
            if (guardDoc.exists()) {
              return { id: guardId, ...guardDoc.data() };
            }
            return { id: guardId, name: 'Unknown', serviceNo: guardId };
          } catch {
            return { id: guardId, name: 'Error loading', serviceNo: guardId };
          }
        });

        const guards = await Promise.all(guardPromises);
        setGuardDetails(guards);
      } catch (error) {
        console.error("Error fetching guard details:", error);
      } finally {
        setLoadingGuards(false);
      }
    };

    fetchGuards();
  }, [operation.guardIds]);

  return (
    <div style={{ 
      marginBottom: '15px', 
      padding: '12px', 
      backgroundColor: 'rgba(15, 23, 42, 0.5)', 
      borderRadius: '8px',
      border: '1px solid rgba(99, 102, 241, 0.2)'
    }}>
      {operation.opId && (
        <div style={{ marginBottom: '8px' }}>
          <strong style={{ color: '#818cf8', fontSize: '14px' }}>Operation ID:</strong>
          <span style={{ 
            color: '#60a5fa', 
            marginLeft: '8px', 
            fontFamily: 'monospace',
            fontSize: '13px'
          }}>
            {operation.opId}
          </span>
        </div>
      )}
      <div>
        <strong style={{ color: '#818cf8', fontSize: '14px' }}>
          {operation.opId ? 'Assigned Guards:' : 'Guard:'}
        </strong>
        {loadingGuards ? (
          <div style={{ color: '#e0e7ff', marginLeft: '8px', fontSize: '12px', marginTop: '5px' }}>
            Loading guards...
          </div>
        ) : guardDetails.length > 0 ? (
          <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {guardDetails.map((guard, idx) => (
              <div key={guard.id || idx} style={{
                padding: '6px 10px',
                backgroundColor: 'rgba(96, 165, 250, 0.15)',
                borderRadius: '6px',
                fontSize: '12px'
              }}>
                <div style={{ color: '#e0e7ff' }}>
                  <strong style={{ color: '#60a5fa' }}>Guard ID:</strong> {guard.serviceNo || guard.serviceNumber || guard.id || 'N/A'}
                </div>
                {guard.name && (
                  <div style={{ color: '#e0e7ff', marginTop: '2px' }}>
                    <strong style={{ color: '#60a5fa' }}>Name:</strong> {guard.name}
                  </div>
                )}
                {(guard.contactNo || guard.mobile || guard.phone) && (
                  <div style={{ color: '#e0e7ff', marginTop: '2px' }}>
                    <strong style={{ color: '#60a5fa' }}>Contact:</strong> {guard.contactNo || guard.mobile || guard.phone}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ color: '#a78bfa', marginLeft: '8px', fontSize: '12px', marginTop: '5px' }}>
            No guards assigned
          </div>
        )}
      </div>
    </div>
  );
};

function Dashboard() {
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState('overview');
  const [guardData, setGuardData] = useState(null);
  const [mapMarkers, setMapMarkers] = useState([]);
  const [selectedMarker, setSelectedMarker] = useState(null);
  const [selectedPieSegment, setSelectedPieSegment] = useState(null);
  const [pieChartAnimationKey, setPieChartAnimationKey] = useState(0);
  
  // Helper function to check if operation should be included based on time window
  const shouldIncludeOperation = useCallback((timePackage) => {
    const now = new Date();
    const currentHour = now.getHours();
    const isDayWindow = currentHour >= 6 && currentHour < 18; // 6 AM to 6 PM
    const isNightWindow = currentHour >= 18 || currentHour < 6; // 6 PM to 6 AM
    
    // Day window: include day and 24-hours
    if (isDayWindow) {
      return timePackage === 'day' || timePackage === '24-hours';
    }
    // Night window: include night and 24-hours
    if (isNightWindow) {
      return timePackage === 'night' || timePackage === '24-hours';
    }
    
    return false;
  }, []);
  
  const fetchOngoingOperations = useCallback(async () => {
    try {
      const now = new Date();
      const operationsSnapshot = await getDocs(collection(db, "operations"));
      const markers = [];
      
      for (const docSnap of operationsSnapshot.docs) {
        const operationData = { id: docSnap.id, ...docSnap.data() };
        const startDate = operationData.jobStartDate?.toDate();
        const endDate = operationData.jobEndDate?.toDate();
        
        // Check if operation is active and matches current time window
        if (startDate && endDate && now >= startDate && now <= endDate) {
          // Filter by time window: only include operations that match current time window
          const timePackage = operationData.timePackage || '';
          if (!shouldIncludeOperation(timePackage)) {
            continue; // Skip operations that don't match current time window
          }
          let userData = null;
          // Fetch user details
          try {
            const userDoc = await getDoc(doc(db, "users", operationData.userId));
            if (userDoc.exists()) {
              userData = { id: userDoc.id, ...userDoc.data() };
            }
          } catch (error) {
            console.log("Error fetching user details:", error);
          }
          
          // Fetch guard details
          let guardsData = [];
          if (operationData.selectedGuardIds && Array.isArray(operationData.selectedGuardIds)) {
            for (const guardId of operationData.selectedGuardIds) {
              try {
                const guardDoc = await getDoc(doc(db, "guards", String(guardId)));
                if (guardDoc.exists()) {
                  guardsData.push({ id: guardDoc.id, ...guardDoc.data() });
                }
              } catch (error) {
                console.log("Error fetching guard details:", error);
              }
            }
          }
          
          // Create map marker if location exists
          if (operationData.location && operationData.location.latitude && operationData.location.longitude) {
            markers.push({
              lat: operationData.location.latitude,
              lng: operationData.location.longitude,
              label: operationData.location.label || `Op: ${operationData.id}`,
              color: '#60a5fa',
              isEmergency: false,
              operationData,
              userData,
              guardsData,
              operationId: operationData.id,
              userId: operationData.userId,
            });
          }
        }
      }
      
      setMapMarkers(markers);
    } catch (error) {
      console.error("Error fetching ongoing operations:", error);
    }
  }, [shouldIncludeOperation]);

  const fetchGuardStatistics = useCallback(async (skipLoading = false) => {
    if (!skipLoading) {
      setLoading(true);
    }
    try {
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

      // Get all guards
      const guardsSnapshot = await getDocs(collection(db, "guards"));
      const allGuards = guardsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      const totalGuards = allGuards.length;

      // Get today's operations - filtered by time window
      const operationsSnapshot = await getDocs(collection(db, "operations"));
      const todayOps = [];
      
      operationsSnapshot.forEach(doc => {
        const op = { id: doc.id, ...doc.data() };
        const startDate = op.jobStartDate?.toDate();
        const endDate = op.jobEndDate?.toDate();
        
        // Check if operation is active today
        if (startDate && endDate && today >= startDate && today <= endDate) {
          // Filter by time window: only include operations that match current time window
          const timePackage = op.timePackage || '';
          if (shouldIncludeOperation(timePackage)) {
            todayOps.push(op);
          }
        }
      });

      // Get all guards assigned to today's operations
      const assignedGuardIds = new Set();
      const assignedOps = []; // { opId, guardIds: [] }
      todayOps.forEach(op => {
        if (op.selectedGuardIds && Array.isArray(op.selectedGuardIds)) {
          const guardIdStrings = op.selectedGuardIds.map(String);
          guardIdStrings.forEach(guardId => assignedGuardIds.add(guardId));
          assignedOps.push({ opId: op.id, guardIds: guardIdStrings });
        }
      });
      const assignedGuards = assignedGuardIds.size;

      // Check reports to see which assigned guards have started
      const startedGuardIds = new Set();
      const startedOps = []; // { opId, guardIds: [] }
      const notStartedOps = []; // { opId, guardIds: [] }
      
      for (const op of todayOps) {
        const startedGuardsForOp = [];
        const notStartedGuardsForOp = [];
        
        if (op.selectedGuardIds && Array.isArray(op.selectedGuardIds)) {
          try {
            const reportRef = collection(db, "report", op.id, "date", todayKey, "guard");
            const reportsSnapshot = await getDocs(reportRef);
            const reportedGuardIds = new Set();
            
            reportsSnapshot.forEach(doc => {
              const reportData = doc.data();
              if (reportData && reportData.start) {
                const guardId = String(reportData.guardId);
                reportedGuardIds.add(guardId);
                startedGuardIds.add(guardId);
                startedGuardsForOp.push(guardId);
              }
            });
            
            // Guards assigned but not started
            op.selectedGuardIds.forEach(guardId => {
              const guardIdStr = String(guardId);
              if (!reportedGuardIds.has(guardIdStr)) {
                notStartedGuardsForOp.push(guardIdStr);
              }
            });
            
            if (startedGuardsForOp.length > 0) {
              startedOps.push({ opId: op.id, guardIds: startedGuardsForOp });
            }
            if (notStartedGuardsForOp.length > 0) {
              notStartedOps.push({ opId: op.id, guardIds: notStartedGuardsForOp });
            }
          } catch {
            // Collection might not exist if no guards have reported yet
            console.log(`No reports yet for operation ${op.id}`);
            const allGuardIds = op.selectedGuardIds.map(String);
            notStartedOps.push({ opId: op.id, guardIds: allGuardIds });
          }
        }
      }
      
      const startedGuards = Math.max(0, startedGuardIds.size);
      const notStartedGuards = Math.max(0, assignedGuards - startedGuards);
      const unassignedGuards = Math.max(0, totalGuards - assignedGuards);

      // Get all guard IDs
      const allGuardIdsArray = Array.from(new Set(
        guardsSnapshot.docs.map(doc => String(doc.id))
      ));
      const unassignedGuardIds = allGuardIdsArray.filter(id => !assignedGuardIds.has(id));

      // Prepare data for pie charts
      const overviewData = [
        { 
          name: 'Assigned', 
          value: assignedGuards, 
          percentage: totalGuards > 0 ? ((assignedGuards / totalGuards) * 100).toFixed(1) : '0.0',
          operations: assignedOps
        },
        { 
          name: 'Unassigned', 
          value: unassignedGuards, 
          percentage: totalGuards > 0 ? ((unassignedGuards / totalGuards) * 100).toFixed(1) : '0.0',
          operations: unassignedGuardIds.map(guardId => ({ opId: null, guardIds: [guardId] }))
        },
      ];

      const statusData = [
        { 
          name: 'Started', 
          value: startedGuards, 
          percentage: assignedGuards > 0 ? ((startedGuards / assignedGuards) * 100).toFixed(1) : '0.0',
          operations: startedOps
        },
        { 
          name: 'Not Started', 
          value: notStartedGuards, 
          percentage: assignedGuards > 0 ? ((notStartedGuards / assignedGuards) * 100).toFixed(1) : '0.0',
          operations: notStartedOps
        },
      ];

      setGuardData({
        totalGuards,
        assignedGuards,
        startedGuards,
        notStartedGuards,
        unassignedGuards,
        overviewData,
        statusData,
      });
      // Increment animation key to trigger animation on refresh
      if (skipLoading) {
        setPieChartAnimationKey(prev => prev + 1);
      }
    } catch (error) {
      console.error("Error fetching guard statistics:", error);
      // Set default data on error to prevent empty page
      setGuardData({
        totalGuards: 0,
        assignedGuards: 0,
        startedGuards: 0,
        notStartedGuards: 0,
        unassignedGuards: 0,
        overviewData: [
          { name: 'Assigned', value: 0, percentage: '0.0', operations: [] },
          { name: 'Unassigned', value: 0, percentage: '0.0', operations: [] },
        ],
        statusData: [
          { name: 'Started', value: 0, percentage: '0.0', operations: [] },
          { name: 'Not Started', value: 0, percentage: '0.0', operations: [] },
        ],
      });
    } finally {
      if (!skipLoading) {
        setLoading(false);
      }
    }
  }, [shouldIncludeOperation]);

  const handleMarkerClick = useCallback((marker) => {
    setSelectedMarker(marker);
  }, []);

  const handleCloseModal = useCallback(() => {
    setSelectedMarker(null);
  }, []);

  useEffect(() => {
    fetchGuardStatistics();
    fetchOngoingOperations();
    
    // Refresh only pie chart data (guard statistics) every 45 seconds without showing loading
    const statsInterval = setInterval(() => {
      fetchGuardStatistics(true); // Pass true to skip loading state
    }, 45000);
    
    return () => clearInterval(statsInterval);
  }, [fetchGuardStatistics, fetchOngoingOperations]);

  if (loading) {
    return (
      <div>
        <h1 className="title-center">Dashboard</h1>
        <Shimmer type="dashboard" />
      </div>
    );
  }

  if (!guardData) {
    return (
      <div>
        <h1 className="title-center">Dashboard</h1>
        <Clock />
        <div style={{ textAlign: "center", marginTop: "50px" }}>
          <p style={{ color: "#e0e7ff" }}>No data available</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="title-center">Dashboard</h1>
      <Clock />
      
      {/* Summary Cards */}
      <div style={{ display: 'flex', justifyContent: 'center', gap: '20px', marginTop: '30px', marginBottom: '20px', flexWrap: 'wrap' }}>
        <div style={{ 
          backgroundColor: 'rgba(129, 140, 248, 0.2)', 
          padding: '15px 30px', 
          borderRadius: '12px',
          border: '1px solid rgba(129, 140, 248, 0.3)'
        }}>
          <div style={{ color: '#e0e7ff', fontSize: '16px', fontWeight: '600', marginBottom: '5px' }}>Total Guards</div>
          <div style={{ color: '#818cf8', fontSize: '32px', fontWeight: 'bold' ,display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
            {guardData.totalGuards}
          </div>
        </div>
        <div style={{ 
          backgroundColor: 'rgba(96, 165, 250, 0.2)', 
          padding: '15px 30px', 
          borderRadius: '12px',
          border: '1px solid rgba(96, 165, 250, 0.3)'
        }}>
          <div style={{ color: '#e0e7ff', fontSize: '16px', fontWeight: '600', marginBottom: '5px' }}>Assigned Now</div>
          <div style={{ color: '#60a5fa', fontSize: '32px', fontWeight: 'bold',display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            {guardData.assignedGuards}
          </div>
        </div>
        <div style={{ 
          backgroundColor: 'rgba(74, 222, 128, 0.2)', 
          padding: '15px 30px', 
          borderRadius: '12px',
          border: '1px solid rgba(74, 222, 128, 0.3)'
        }}>
          <div style={{ color: '#e0e7ff', fontSize: '16px', fontWeight: '600', marginBottom: '5px' }}>Started</div>
          <div style={{ color: '#4ade80', fontSize: '32px', fontWeight: 'bold' ,display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
            {guardData.startedGuards}
          </div>
        </div>
        <div style={{ 
          backgroundColor: 'rgba(167, 139, 250, 0.2)', 
          padding: '15px 30px', 
          borderRadius: '12px',
          border: '1px solid rgba(167, 139, 250, 0.3)'
        }}>
          <div style={{ color: '#e0e7ff', fontSize: '16px', fontWeight: '600', marginBottom: '5px' }}>Not Started</div>
          <div style={{ color: '#a78bfa', fontSize: '32px', fontWeight: 'bold' ,display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
            {guardData.notStartedGuards}
          </div>
        </div>
      </div>

      {/* Chart and Map Layout */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', padding: '20px', maxWidth: '1800px', margin: '0 auto' }}>
        {/* Left Side - Pie Chart */}
        <div style={{ width: '100%' }}>
          <h2 style={{ color: '#e0e7ff', marginBottom: '20px', textAlign: 'center' }}>Guard Statistics</h2>
          
          {/* Toggle Buttons */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', marginBottom: '20px' }}>
            <button
              onClick={() => setView('overview')}
              style={{
                padding: '10px 20px',
                backgroundColor: view === 'overview' ? '#6366f1' : 'rgba(99, 102, 241, 0.2)',
                color: '#e0e7ff',
                border: '1px solid rgba(99, 102, 241, 0.3)',
                borderRadius: '8px',
                cursor: 'pointer',
                fontSize: '14px',
                fontWeight: '600'
              }}
            >
              View by Assignment
            </button>
            <button
              onClick={() => setView('status')}
              style={{
                padding: '10px 20px',
                backgroundColor: view === 'status' ? '#6366f1' : 'rgba(99, 102, 241, 0.2)',
                color: '#e0e7ff',
                border: '1px solid rgba(99, 102, 241, 0.3)',
                borderRadius: '8px',
                cursor: 'pointer',
                fontSize: '14px',
                fontWeight: '600'
              }}
            >
              View by Status
            </button>
          </div>

          {/* Pie Chart */}
          {guardData.totalGuards > 0 ? (
            <div style={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
              <ResponsiveContainer width="100%" height={400}>
                <PieChart>
                  <Pie
                    key={pieChartAnimationKey}
                    data={view === 'overview' ? guardData.overviewData : guardData.statusData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={renderCustomizedLabel}
                    outerRadius={120}
                    fill="#8884d8"
                    dataKey="value"
                    isAnimationActive={true}
                    animationBegin={0}
                    animationDuration={800}
                    animationEasing="ease-out"
                    onClick={(data) => {
                      if (data && data.name) {
                        setSelectedPieSegment({
                          view: view,
                          segmentName: data.name,
                          operations: data.operations || []
                        });
                      }
                    }}
                  >
                    {(view === 'overview' ? guardData.overviewData : guardData.statusData).map((entry, index) => (
                      <Cell 
                        key={`cell-${index}`} 
                        fill={COLORS[entry.name] || '#8884d8'} 
                        style={{ cursor: 'pointer' }}
                      />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'rgba(15, 23, 42, 0.95)',
                      border: '1px solid rgba(99, 102, 241, 0.3)',
                      borderRadius: '8px',
                      color: '#e0e7ff'
                    }}
                    labelStyle={{ color: '#e0e7ff' }}
                    itemStyle={{ color: '#e0e7ff' }}
                    formatter={(value, name) => [value, name]}
                  />
                  <Legend 
                    wrapperStyle={{ paddingTop: '20px', color: '#e0e7ff' }}
                    formatter={(value, entry) => {
                      if (!entry || !entry.payload) return null;
                      return (
                        <span style={{ color: '#e0e7ff' }}>
                          {value}: {entry.payload.value} ({entry.payload.percentage}%)
                        </span>
                      );
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div style={{ textAlign: 'center', marginTop: '50px' }}>
              <p style={{ color: '#e0e7ff' }}>No guard data available to display chart</p>
            </div>
          )}
          {selectedPieSegment && selectedPieSegment.operations && selectedPieSegment.operations.length > 0 && (
            <div style={{ 
              marginTop: '20px', 
              padding: '15px', 
              backgroundColor: 'rgba(99, 102, 241, 0.1)', 
              borderRadius: '8px',
              border: '1px solid rgba(99, 102, 241, 0.3)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <h3 style={{ color: '#e0e7ff', margin: 0 }}>
                  {selectedPieSegment.segmentName} ({selectedPieSegment.operations.length} {selectedPieSegment.operations.length === 1 ? 'entry' : 'entries'})
                </h3>
                <button
                  onClick={() => setSelectedPieSegment(null)}
                  style={{
                    padding: '5px 10px',
                    backgroundColor: 'rgba(99, 102, 241, 0.2)',
                    color: '#e0e7ff',
                    border: '1px solid rgba(99, 102, 241, 0.3)',
                    borderRadius: '6px',
                    cursor: 'pointer'
                  }}
                >
                  Close
                </button>
              </div>
              <div style={{ 
                maxHeight: '300px', 
                overflowY: 'auto',
              }}>
                {selectedPieSegment.operations.map((op, index) => (
                  <OperationDetails key={op.opId || op.guardIds?.[0] || index} operation={op} />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Side - Map */}
        <div style={{ width: '100%' }}>
          <h2 style={{ color: '#e0e7ff', marginBottom: '20px', textAlign: 'center' }}>Ongoing Operations</h2>
          
          <div style={{ height: '460px', borderRadius: '12px', overflow: 'hidden', border: '1px solid rgba(99, 102, 241, 0.3)' }}>
            <Map
              initialCenter={[79.8612, 6.9271]}
              initialZoom={8}
              staticMarkers={mapMarkers}
              searchCountries="lk"
              onStaticMarkerClick={handleMarkerClick}
            />
          </div>
        </div>
      </div>

      {/* Marker Details Modal */}
      {selectedMarker && (
        <div 
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 99999999,
          }}
          onClick={handleCloseModal}
        >
          <div 
            style={{
              backgroundColor: '#1e293b',
              borderRadius: '12px',
              padding: '30px',
              maxWidth: '500px',
              width: '90%',
              maxHeight: '80vh',
              overflow: 'auto',
              border: '1px solid rgba(99, 102, 241, 0.3)',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)',
              zIndex: 99999999,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 style={{ color: '#e0e7ff', margin: 0, fontSize: '24px' }}>📍 Operation Details</h2>
              <button
                onClick={handleCloseModal}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#e0e7ff',
                  fontSize: '24px',
                  cursor: 'pointer',
                  padding: '0',
                  width: '30px',
                  height: '30px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: '4px',
                }}
                onMouseEnter={(e) => e.target.style.backgroundColor = 'rgba(99, 102, 241, 0.2)'}
                onMouseLeave={(e) => e.target.style.backgroundColor = 'transparent'}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              {/* Operation ID */}
              {selectedMarker.operationId && (
                <div>
                  <strong style={{ color: '#818cf8', fontSize: '14px', display: 'block', marginBottom: '5px' }}>Operation ID:</strong>
                  <span style={{ color: '#e0e7ff' }}>{selectedMarker.operationId}</span>
                </div>
              )}

              {/* Guard Details */}
              {selectedMarker.guardsData && selectedMarker.guardsData.length > 0 ? (
                <div>
                  <strong style={{ color: '#818cf8', fontSize: '14px', display: 'block', marginBottom: '5px' }}>Guard{selectedMarker.guardsData.length > 1 ? 's' : ''}:</strong>
                  {selectedMarker.guardsData.map((guard, idx) => (
                    <div key={idx} style={{ marginLeft: '10px', marginTop: '8px', padding: '10px', backgroundColor: 'rgba(99, 102, 241, 0.1)', borderRadius: '8px' }}>
                      <div style={{ color: '#e0e7ff', marginBottom: '5px' }}>
                        <strong>Guard ID:</strong> {guard.serviceNo || guard.serviceNumber || guard.id || 'N/A'}
                      </div>
                      <div style={{ color: '#e0e7ff' }}>
                        <strong>Mobile:</strong> {guard.contactNo || guard.mobile || guard.phone || 'N/A'}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div>
                  <strong style={{ color: '#818cf8', fontSize: '14px', display: 'block', marginBottom: '5px' }}>Guard:</strong>
                  <span style={{ color: '#e0e7ff' }}>No guard assigned</span>
                </div>
              )}

              {/* Client Details */}
              {selectedMarker.userData ? (
                <div>
                  <strong style={{ color: '#818cf8', fontSize: '14px', display: 'block', marginBottom: '5px' }}>Client:</strong>
                  <div style={{ marginLeft: '10px', padding: '10px', backgroundColor: 'rgba(99, 102, 241, 0.1)', borderRadius: '8px' }}>
                    <div style={{ color: '#e0e7ff', marginBottom: '5px' }}>
                      <strong>Name:</strong> {selectedMarker.userData.name || 'N/A'}
                    </div>
                    <div style={{ color: '#e0e7ff' }}>
                      <strong>Mobile:</strong> {selectedMarker.userData.mobile || 'N/A'}
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <strong style={{ color: '#818cf8', fontSize: '14px', display: 'block', marginBottom: '5px' }}>Client:</strong>
                  <span style={{ color: '#e0e7ff' }}>No client data available</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Dashboard;
