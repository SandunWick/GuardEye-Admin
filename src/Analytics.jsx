import React, { useState, useEffect } from "react";
import { collection, getDocs, doc, getDoc } from "firebase/firestore";
import { db } from "./firebase";
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip, LineChart, Line, XAxis, YAxis, CartesianGrid } from "recharts";
import Shimmer from "./components/Shimmer.jsx";
import "./layout.css";

const COLORS = {
  'Responded': '#60a5fa',
  'Missed': '#a78bfa',
  'Wrong Location': '#818cf8',
};

const CHECKPOINT_COLORS = {
  'Done': '#60a5fa',
  'Missed': '#a78bfa',
};

function Analytics() {
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState('alerts'); // 'alerts', 'checkpoints', or 'operations'
  const [randomAlertData, setRandomAlertData] = useState([]);
  const [checkpointData, setCheckpointData] = useState([]);
  const [monthlyOperations, setMonthlyOperations] = useState([]);
  const [operationStats, setOperationStats] = useState([]);
  const [selectedMonthOperations, setSelectedMonthOperations] = useState(null);
  const [selectedPieSegment, setSelectedPieSegment] = useState(null);
  const [pieChartAnimationKey, setPieChartAnimationKey] = useState(0);
  const [summaryStats, setSummaryStats] = useState({
    totalOperations: 0,
    totalRevenue: 0,
    totalGuards: 0,
    totalClients: 0,
  });

  useEffect(() => {
    fetchAllAnalytics();
    
    // Refresh only pie chart data every 45 seconds without showing loading
    const pieChartInterval = setInterval(() => {
      refreshPieChartData();
    }, 45000);
    
    return () => clearInterval(pieChartInterval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchAllAnalytics = async () => {
    try {
      setLoading(true);
      
      // Fetch all data in parallel
      const [
        randomAlerts,
        checkpoints,
        monthlyOps,
        opsStats,
        summary
      ] = await Promise.all([
        fetchRandomAlertStats(),
        fetchCheckpointStats(),
        fetchMonthlyOperations(),
        fetchOperationStats(),
        fetchSummaryStats(),
      ]);

      setRandomAlertData(randomAlerts);
      setCheckpointData(checkpoints);
      setMonthlyOperations(monthlyOps);
      setOperationStats(opsStats);
      setSummaryStats(summary);
    } catch (error) {
      console.error("Error fetching analytics:", error);
    } finally {
      setLoading(false);
    }
  };

  const refreshPieChartData = async () => {
    try {
      // Only refresh pie chart data (alerts, checkpoints, operations stats)
      // Don't refresh summary stats or monthly operations
      const [
        randomAlerts,
        checkpoints,
        opsStats
      ] = await Promise.all([
        fetchRandomAlertStats(),
        fetchCheckpointStats(),
        fetchOperationStats(),
      ]);

      setRandomAlertData(randomAlerts);
      setCheckpointData(checkpoints);
      setOperationStats(opsStats);
      // Increment animation key to trigger animation
      setPieChartAnimationKey(prev => prev + 1);
    } catch (error) {
      console.error("Error refreshing pie chart data:", error);
    }
  };

  const fetchSummaryStats = async () => {
    try {
      const [opsSnap, usersSnap, guardsSnap] = await Promise.all([
        getDocs(collection(db, "operations")),
        getDocs(collection(db, "users")),
        getDocs(collection(db, "guards")),
      ]);

      let totalRevenue = 0;
      opsSnap.docs.forEach(doc => {
        const data = doc.data();
        if (data.totalFee) {
          totalRevenue += parseFloat(data.totalFee);
        }
      });

      usersSnap.docs.forEach(userDoc => {
        const data = userDoc.data();
        if (data.paymentHistory) {
          const paymentHistory = Array.isArray(data.paymentHistory) 
            ? data.paymentHistory 
            : [data.paymentHistory];
          paymentHistory.forEach(payment => {
            if (payment && payment.amount) {
              totalRevenue += parseFloat(payment.amount);
            }
          });
        }
      });
      
      return {
        totalOperations: opsSnap.size,
        totalRevenue,
        totalGuards: guardsSnap.size,
        totalClients: usersSnap.size,
      };
    } catch (error) {
      console.error("Error fetching summary stats:", error);
      return { totalOperations: 0, totalRevenue: 0, totalGuards: 0, totalClients: 0 };
    }
  };

  // Helper function to check if operation should be included based on time window
  const shouldIncludeOperation = (timePackage) => {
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
  };

  const fetchRandomAlertStats = async () => {
    try {
      const operationsSnapshot = await getDocs(collection(db, "operations"));
      const respondedOps = new Map(); // opId -> [guardIds]
      const missedOps = new Map();
      const wrongLocationOps = new Map();

      for (const opDoc of operationsSnapshot.docs) {
        const opId = opDoc.id;
        const operationData = opDoc.data();
        
        // Filter by time window: only include operations that match current time window
        const timePackage = operationData.timePackage || '';
        if (!shouldIncludeOperation(timePackage)) {
          continue; // Skip operations that don't match current time window
        }
        
        // Get only current day
        const today = new Date();
        const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
        
        if (operationData.selectedGuardIds && Array.isArray(operationData.selectedGuardIds)) {
          for (const guardId of operationData.selectedGuardIds) {
            try {
              const randomAlertsRef = collection(
                db, 
                'report', opId, 'date', todayKey, 'guard', String(guardId), 'randomalert'
              );
              const alertsSnapshot = await getDocs(randomAlertsRef);
              
              alertsSnapshot.docs.forEach(alertDoc => {
                const alertData = alertDoc.data();
                if (alertData.respondedAt) {
                  if (alertData.match === false) {
                    if (!wrongLocationOps.has(opId)) wrongLocationOps.set(opId, []);
                    wrongLocationOps.get(opId).push(String(guardId));
                  } else {
                    if (!respondedOps.has(opId)) respondedOps.set(opId, []);
                    respondedOps.get(opId).push(String(guardId));
                  }
                } else if (alertData.sentAt) {
                  if (!missedOps.has(opId)) missedOps.set(opId, []);
                  missedOps.get(opId).push(String(guardId));
                }
              });
            } catch {
              // Guard or date doesn't exist, skip
            }
          }
        }
      }

      return [
        { name: 'Responded', value: respondedOps.size, operations: Array.from(respondedOps.entries()).map(([opId, guards]) => ({ opId, guardIds: guards })) },
        { name: 'Missed', value: missedOps.size, operations: Array.from(missedOps.entries()).map(([opId, guards]) => ({ opId, guardIds: guards })) },
        { name: 'Wrong Location', value: wrongLocationOps.size, operations: Array.from(wrongLocationOps.entries()).map(([opId, guards]) => ({ opId, guardIds: guards })) },
      ];
    } catch (error) {
      console.error("Error fetching random alert stats:", error);
      return [];
    }
  };

  const fetchCheckpointStats = async () => {
    try {
      const operationsSnapshot = await getDocs(collection(db, "operations"));
      const today = new Date();
      const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      
      const doneGuards = []; // [{ opId, guardId }]
      const missedGuards = []; // [{ opId, guardId }]

      // Only check operations that are active today
      for (const opDoc of operationsSnapshot.docs) {
        const opId = opDoc.id;
        const operationData = opDoc.data();
        
        // Filter by time window: only include operations that match current time window
        const timePackage = operationData.timePackage || '';
        if (!shouldIncludeOperation(timePackage)) {
          continue; // Skip operations that don't match current time window
        }
        
        // Check if operation is active today
        const startDate = operationData.jobStartDate?.toDate?.() || (operationData.jobStartDate?.seconds ? new Date(operationData.jobStartDate.seconds * 1000) : null);
        const endDate = operationData.jobEndDate?.toDate?.() || (operationData.jobEndDate?.seconds ? new Date(operationData.jobEndDate.seconds * 1000) : null);
        
        // Skip if operation is not active today
        if (!startDate || !endDate) {
          continue;
        }
        
        // Check if today is within operation date range
        if (today >= startDate && today <= endDate) {
          if (operationData.selectedGuardIds && Array.isArray(operationData.selectedGuardIds)) {
            for (const guardId of operationData.selectedGuardIds) {
              try {
                const checkpointsRef = collection(
                  db, 
                  'report', opId, 'date', todayKey, 'guard', String(guardId), 'checkpoints'
                );
                const checkpointsSnapshot = await getDocs(checkpointsRef);
                
                if (checkpointsSnapshot.docs.length > 0) {
                  // Guard completed checkpoints
                  doneGuards.push({ opId, guardId: String(guardId) });
                } else {
                  // Guard didn't complete checkpoints
                  missedGuards.push({ opId, guardId: String(guardId) });
                }
              } catch {
                // No checkpoints for this guard/date - missed
                missedGuards.push({ opId, guardId: String(guardId) });
              }
            }
          }
        }
      }

      // Group by operation ID for display
      const doneOpsMap = new Map();
      doneGuards.forEach(({ opId, guardId }) => {
        if (!doneOpsMap.has(opId)) doneOpsMap.set(opId, []);
        doneOpsMap.get(opId).push(guardId);
      });

      const missedOpsMap = new Map();
      missedGuards.forEach(({ opId, guardId }) => {
        if (!missedOpsMap.has(opId)) missedOpsMap.set(opId, []);
        missedOpsMap.get(opId).push(guardId);
      });

      return [
        { 
          name: 'Done', 
          value: doneGuards.length, 
          operations: Array.from(doneOpsMap.entries()).map(([opId, guardIds]) => ({ opId, guardIds })) 
        },
        { 
          name: 'Missed', 
          value: missedGuards.length, 
          operations: Array.from(missedOpsMap.entries()).map(([opId, guardIds]) => ({ opId, guardIds })) 
        },
      ];
    } catch (error) {
      console.error("Error fetching checkpoint stats:", error);
      return [];
    }
  };

  const fetchOperationStats = async () => {
    try {
      const operationsSnapshot = await getDocs(collection(db, "operations"));
      const scheduledOps = [];
      const ongoingOps = [];
      const completedOps = [];
      const now = new Date();

      operationsSnapshot.docs.forEach(opDoc => {
        const opId = opDoc.id;
        const data = opDoc.data();
        
        // Filter by time window: only include operations that match current time window
        const timePackage = data.timePackage || '';
        if (!shouldIncludeOperation(timePackage)) {
          return; // Skip operations that don't match current time window
        }
        
        const startDate = data.jobStartDate?.toDate?.() || new Date(data.jobStartDate?.seconds * 1000);
        const endDate = data.jobEndDate?.toDate?.() || new Date(data.jobEndDate?.seconds * 1000);
        const guardIds = data.selectedGuardIds && Array.isArray(data.selectedGuardIds) 
          ? data.selectedGuardIds.map(String)
          : [];

        if (now < startDate) {
          scheduledOps.push({ opId, guardIds });
        } else if (now >= startDate && now <= endDate) {
          ongoingOps.push({ opId, guardIds });
        } else {
          completedOps.push({ opId, guardIds });
        }
      });

      return [
        { name: 'Scheduled', value: scheduledOps.length, operations: scheduledOps },
        { name: 'Ongoing', value: ongoingOps.length, operations: ongoingOps },
        { name: 'Completed', value: completedOps.length, operations: completedOps },
      ];
    } catch (error) {
      console.error("Error fetching operation stats:", error);
      return [];
    }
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
        <div>
          <strong style={{ color: '#818cf8', fontSize: '14px' }}>Assigned Guards:</strong>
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

  const fetchMonthlyOperations = async () => {
    try {
      const monthlyOps = {}; // monthKey -> { count, operationIds }

      // Fetch all operations
      const operationsSnapshot = await getDocs(collection(db, "operations"));
      operationsSnapshot.docs.forEach(opDoc => {
        const opId = opDoc.id;
        const data = opDoc.data();
        
        // Use createdAt, jobStartDate, or any booking date
        const timestamp = data.createdAt || data.jobStartDate || data.bookedAt;
        if (timestamp) {
          const date = timestamp?.toDate ? timestamp.toDate() : new Date(timestamp.seconds * 1000);
          
          // Check for invalid dates
          if (isNaN(date.getTime())) {
            return;
          }
          
          // Create month key (YYYY-MM format)
          const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
          const monthLabel = date.toLocaleString('default', { month: 'short', year: 'numeric' });
          
          if (!monthlyOps[monthKey]) {
            monthlyOps[monthKey] = { 
              month: monthKey,
              monthLabel: monthLabel,
              count: 0,
              operationIds: []
            };
          }
          
          monthlyOps[monthKey].count += 1;
          monthlyOps[monthKey].operationIds.push(opId);
        }
      });

      // Convert to array and sort by month
      const result = Object.values(monthlyOps).sort((a, b) => {
        return a.month.localeCompare(b.month);
      });
      
      return result;
    } catch (error) {
      console.error("Error fetching monthly operations:", error);
      return [];
    }
  };


  if (loading) {
    return (
      <div>
        <h1 className="title-center">Analytics Dashboard</h1>
        <div style={{ padding: "20px" }}>
          <Shimmer type="cards" />
          <div style={{ marginTop: "40px" }}>
            <Shimmer type="chart" />
          </div>
          <div style={{ marginTop: "40px" }}>
            <Shimmer type="chart" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: "20px" }}>
      <h1 className="title-center">Analytics Dashboard</h1>

      {/* Summary Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '20px', marginBottom: '40px' }}>
        <div style={{ backgroundColor: 'rgba(198, 120, 91, 0.22)', padding: '20px', borderRadius: '12px', border: '1px solid rgba(237, 238, 245, 1)' }}>
          <h3 style={{ color: '#eeeef1ff', margin: '0 0 10px 0', fontSize: '14px',display: 'flex', flexDirection: 'column', alignItems: 'center', }}>Total Operations</h3>
          <p style={{ color: '#ec440cff', fontSize: '32px', fontWeight: 'bold',display: 'flex', flexDirection: 'column', alignItems: 'center', margin: 0 }}>{summaryStats.totalOperations}</p>
        </div>
        <div style={{ backgroundColor: 'rgba(106, 181, 111, 0.28)', padding: '20px', borderRadius: '12px', border: '1px solid rgba(247, 247, 247, 1)' }}>
          <h3 style={{ color: '#f0f1f5ff', margin: '0 0 10px 0', fontSize: '14px',display: 'flex', flexDirection: 'column', alignItems: 'center', }}>Total Guards</h3>
          <p style={{ color: '#11b239ff', fontSize: '32px', fontWeight: 'bold',display: 'flex', flexDirection: 'column', alignItems: 'center', margin: 0 }}>{summaryStats.totalGuards}</p>
        </div>
        <div style={{ backgroundColor: 'rgba(77, 144, 162, 0.39)', padding: '20px', borderRadius: '12px', border: '1px solid rgba(246, 246, 252, 1)' }}>
          <h3 style={{ color: '#e8e9f1ff', margin: '0 0 10px 0', fontSize: '14px',display: 'flex', flexDirection: 'column', alignItems: 'center', }}>Total Clients</h3>
          <p style={{ color: '#09cbf2ff', fontSize: '32px', fontWeight: 'bold',display: 'flex', flexDirection: 'column', alignItems: 'center', margin: 0 }}>{summaryStats.totalClients}</p>
        </div>
      </div>

      {/* Pie Chart with Toggle */}
      <div style={{ backgroundColor: 'rgba(15, 23, 42, 0.5)', padding: '25px', borderRadius: '12px', border: '1px solid rgba(99, 102, 241, 0.3)', marginBottom: '40px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h2 style={{ color: '#e0e7ff', margin: 0, textAlign: 'center', flex: 1 }}>
            {view === 'alerts' ? 'Random Alert Responses (Today)' : view === 'checkpoints' ? 'Checkpoint Status (Today)' : 'Operation Status'}
          </h2>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              onClick={() => setView('alerts')}
              style={{
                padding: '8px 16px',
                backgroundColor: view === 'alerts' ? '#6366f1' : 'rgba(99, 102, 241, 0.2)',
                color: '#e0e7ff',
                border: '1px solid rgba(99, 102, 241, 0.3)',
                borderRadius: '6px',
                cursor: 'pointer'
              }}
            >
              Alerts
            </button>
            <button
              onClick={() => setView('checkpoints')}
              style={{
                padding: '8px 16px',
                backgroundColor: view === 'checkpoints' ? '#6366f1' : 'rgba(99, 102, 241, 0.2)',
                color: '#e0e7ff',
                border: '1px solid rgba(99, 102, 241, 0.3)',
                borderRadius: '6px',
                cursor: 'pointer'
              }}
            >
              Checkpoints
            </button>
            <button
              onClick={() => setView('operations')}
              style={{
                padding: '8px 16px',
                backgroundColor: view === 'operations' ? '#6366f1' : 'rgba(99, 102, 241, 0.2)',
                color: '#e0e7ff',
                border: '1px solid rgba(99, 102, 241, 0.3)',
                borderRadius: '6px',
                cursor: 'pointer'
              }}
            >
              Operations
            </button>
          </div>
        </div>
        {(view === 'alerts' ? randomAlertData : view === 'checkpoints' ? checkpointData : operationStats).length > 0 ? (
          <ResponsiveContainer width="100%" height={400}>
            <PieChart>
              <Pie
                key={pieChartAnimationKey}
                data={view === 'alerts' ? randomAlertData : view === 'checkpoints' ? checkpointData : operationStats}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                outerRadius={100}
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
                {(view === 'alerts' ? randomAlertData : view === 'checkpoints' ? checkpointData : operationStats).map((entry, index) => (
                  <Cell 
                    key={`cell-${index}`} 
                    fill={
                      view === 'alerts' ? (COLORS[entry.name] || '#8884d8')
                      : view === 'checkpoints' ? (CHECKPOINT_COLORS[entry.name] || '#8884d8')
                      : (entry.name === 'Scheduled' ? '#818cf8' : entry.name === 'Ongoing' ? '#60a5fa' : '#a78bfa')
                    } 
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
              />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <p style={{ color: '#e0e7ff', textAlign: 'center' }}>No data available</p>
        )}
        {selectedPieSegment && selectedPieSegment.operations.length > 0 && (
          <div style={{ 
            marginTop: '20px', 
            padding: '15px', 
            backgroundColor: 'rgba(99, 102, 241, 0.1)', 
            borderRadius: '8px',
            border: '1px solid rgba(99, 102, 241, 0.3)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h3 style={{ color: '#e0e7ff', margin: 0 }}>
                {selectedPieSegment.segmentName} ({selectedPieSegment.operations.length} {selectedPieSegment.operations.length === 1 ? 'operation' : 'operations'})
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
                <OperationDetails key={op.opId || index} operation={op} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Monthly Operations Line Chart */}
      <div style={{ backgroundColor: 'rgba(15, 23, 42, 0.5)', padding: '25px', borderRadius: '12px', border: '1px solid rgba(99, 102, 241, 0.3)', marginBottom: '40px' }}>
        <h2 style={{ color: '#e0e7ff', marginBottom: '20px', textAlign: 'center' }}>Operations Count by Month</h2>
        {monthlyOperations.length > 0 ? (
          <>
            <ResponsiveContainer width="100%" height={400}>
              <LineChart 
                data={monthlyOperations} 
                margin={{ left: 10, right: 10 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(99, 102, 241, 0.2)" />
                <XAxis 
                  dataKey="monthLabel" 
                  stroke="#818cf8" 
                  interval="preserveStartEnd"
                  angle={-45}
                  textAnchor="end"
                  height={60}
                />
                <YAxis stroke="#818cf8" />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'rgba(15, 23, 42, 0.95)',
                    border: '1px solid rgba(99, 102, 241, 0.3)',
                    borderRadius: '8px',
                    color: '#e0e7ff',
                    cursor: 'pointer'
                  }}
                  labelStyle={{ color: '#e0e7ff' }}
                  itemStyle={{ color: '#e0e7ff' }}
                  formatter={(value) => `${value} operations`}
                  cursor={{ stroke: '#60a5fa', strokeWidth: 2 }}
                />
                <Legend />
                <Line 
                  type="monotone" 
                  dataKey="count" 
                  stroke="#60a5fa" 
                  strokeWidth={2}
                  dot={(props) => {
                    const { cx, cy, payload } = props;
                    return (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={4}
                        fill="#60a5fa"
                        style={{ cursor: 'pointer' }}
                        onClick={() => {
                          if (payload) {
                            setSelectedMonthOperations(payload);
                          }
                        }}
                      />
                    );
                  }}
                  activeDot={(props) => {
                    const { cx, cy, payload } = props;
                    return (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={6}
                        fill="#60a5fa"
                        stroke="#e0e7ff"
                        strokeWidth={2}
                        style={{ cursor: 'pointer' }}
                        onClick={() => {
                          if (payload) {
                            setSelectedMonthOperations(payload);
                          }
                        }}
                      />
                    );
                  }}
                />
              </LineChart>
            </ResponsiveContainer>
            {selectedMonthOperations && (
              <div style={{ 
                marginTop: '20px', 
                padding: '15px', 
                backgroundColor: 'rgba(99, 102, 241, 0.1)', 
                borderRadius: '8px',
                border: '1px solid rgba(99, 102, 241, 0.3)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <h3 style={{ color: '#e0e7ff', margin: 0 }}>
                    Operations in {selectedMonthOperations.monthLabel} ({selectedMonthOperations.count} operations)
                  </h3>
                  <button
                    onClick={() => setSelectedMonthOperations(null)}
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
                  maxHeight: '200px', 
                  overflowY: 'auto',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '8px'
                }}>
                  {selectedMonthOperations.operationIds.map((opId) => (
                    <span
                      key={opId}
                      style={{
                        padding: '6px 12px',
                        backgroundColor: 'rgba(96, 165, 250, 0.2)',
                        color: '#60a5fa',
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontFamily: 'monospace'
                      }}
                    >
                      {opId}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <p style={{ color: '#e0e7ff', textAlign: 'center' }}>No operation data available</p>
        )}
      </div>
    </div>
  );
}

export default Analytics;
