import React, { useEffect, useState } from "react";
import { AlertTriangle, Bell, X } from "lucide-react";
import { database } from "./firebase";
import { ref, onChildAdded } from "firebase/database";
import "./layout.css";

function WarningsBar() {
  const [latest, setLatest] = useState(null);
  const [showLatest, setShowLatest] = useState(false);
  // Transient popup + on-demand full list via bell icon
  const [list, setList] = useState([]);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    const r = ref(database, `alerts/admin`);
    const unsub = onChildAdded(r, (snap) => {
      const v = snap.val();
      setLatest(v);
      setList((prev) => [...prev, v]);
      setShowLatest(true);
      // auto hide latest banner after 20 seconds
      setTimeout(() => setShowLatest(false), 20000);
    });
    return () => { try { unsub(); } catch { return; } };
  }, []);

  function formatSubtype(subtype) {
    if (!subtype || typeof subtype !== 'string') return null;
    const s = subtype.trim();
    if (!s) return null;
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  return (
    <div className="warnings-bar">
      <div className="alerts-header bar-header">
        <span style={{ display:'flex', alignItems:'center', gap:8 }}>
          <AlertTriangle size={18} />
          Alerts
        </span>
        <button className="bar-icon" onClick={() => setShowAll(true)} title="View all alerts">
          <Bell size={18} />
        </button>
      </div>

      {/* Latest compact popup, auto-disappears after 20s */}
      {latest && showLatest && (
        <div className="wb-toast wb-emergency">
          <div className="wb-title">
            <AlertTriangle size={18} />
            <span>Security Alert</span>
            {formatSubtype(latest?.subtype) ? (<span className="wb-badge">{formatSubtype(latest.subtype)}</span>) : null}
          </div>
          <div className="wb-time">{new Date(latest.createdAt || Date.now()).toLocaleTimeString()}</div>
          <div className="wb-fields">
            <div>
              <div className="wb-label">Operation ID</div>
              <div className="wb-value" title={latest.opId || ''}>{latest.opId || '-'}</div>
            </div>
            <div>
              <div className="wb-label">Guard ID</div>
              <div className="wb-value" title={latest.guardId || ''}>{latest.guardId || '-'}</div>
            </div>
            <div>
              <div className="wb-label">Location</div>
              <div className="wb-value">
                {latest?.location && typeof latest.location.lat === 'number' && typeof latest.location.lng === 'number' ? (
                  <a
                    className="wb-link"
                    href={`https://www.google.com/maps?q=${latest.location.lat},${latest.location.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`${latest.location.lat}, ${latest.location.lng}`}
                  >
                    View on Map
                  </a>
                ) : '-' }
              </div>
            </div>
          </div>
        </div>
      )}

      {showAll && (
        <div className="wb-modal" onClick={() => setShowAll(false)}>
          <div className="wb-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="wb-modal-header">
              <div className="wb-modal-title"><AlertTriangle size={18} /> All Alerts</div>
              <button className="wb-close" onClick={() => setShowAll(false)} aria-label="Close"><X size={16} /></button>
            </div>
            <div className="wb-list">
              {list.length === 0 ? (
                <div className="wb-empty">No alerts</div>
              ) : (
                list.slice(-100).reverse().map((v, i) => (
                  <div key={i} className="wb-item wb-toast wb-emergency">
                    <div className="wb-title">
                      <AlertTriangle size={16} />
                      <span>Security Alert</span>
                      {formatSubtype(v?.subtype) ? (<span className="wb-badge">{formatSubtype(v.subtype)}</span>) : null}
                    </div>
                    <div className="wb-time">{new Date(v.createdAt || Date.now()).toLocaleString()}</div>
                    <div className="wb-fields">
                      <div>
                        <div className="wb-label">Operation ID</div>
                        <div className="wb-value" title={v.opId || ''}>{v.opId || '-'}</div>
                      </div>
                      <div>
                        <div className="wb-label">Guard ID</div>
                        <div className="wb-value" title={v.guardId || ''}>{v.guardId || '-'}</div>
                      </div>
                      <div>
                        <div className="wb-label">Location</div>
                        <div className="wb-value">
                          {v?.location && typeof v.location.lat === 'number' && typeof v.location.lng === 'number' ? (
                            <a
                              className="wb-link"
                              href={`https://www.google.com/maps?q=${v.location.lat},${v.location.lng}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`${v.location.lat}, ${v.location.lng}`}
                            >
                              {v.location.lat}, {v.location.lng}
                            </a>
                          ) : '-' }
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default WarningsBar;