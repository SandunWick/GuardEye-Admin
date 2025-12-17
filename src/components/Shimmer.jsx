import React from 'react';
import './Shimmer.css';

const Shimmer = ({ type = 'table', columns = 3 }) => {
  if (type === 'table') {
    const columnArray = [...Array(columns)];
    return (
      <div className="shimmer-container">
        <div className="shimmer-table">
          <div className="shimmer-row shimmer-header" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}>
            {columnArray.map((_, i) => (
              <div key={i} className="shimmer-cell"></div>
            ))}
          </div>
          {[...Array(5)].map((_, i) => (
            <div key={i} className="shimmer-row" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}>
              {columnArray.map((_, j) => (
                <div key={j} className="shimmer-cell"></div>
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (type === 'cards') {
    return (
      <div className="shimmer-container">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '20px' }}>
          {[...Array(3)].map((_, i) => (
            <div key={i} className="shimmer-card"></div>
          ))}
        </div>
      </div>
    );
  }

  if (type === 'chart') {
    return (
      <div className="shimmer-container">
        <div className="shimmer-chart"></div>
      </div>
    );
  }

  if (type === 'dashboard') {
    return (
      <div className="shimmer-container">
        {/* Summary Cards */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: '20px', marginTop: '30px', marginBottom: '20px', flexWrap: 'wrap' }}>
          {[...Array(4)].map((_, i) => (
            <div key={i} className="shimmer-card" style={{ width: '200px', height: '100px' }}></div>
          ))}
        </div>
        {/* Chart and Map Layout */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', padding: '20px' }}>
          <div className="shimmer-chart" style={{ height: '400px' }}></div>
          <div className="shimmer-chart" style={{ height: '400px' }}></div>
        </div>
      </div>
    );
  }

  return (
    <div className="shimmer-container">
      <div className="shimmer-box"></div>
    </div>
  );
};

export default Shimmer;

