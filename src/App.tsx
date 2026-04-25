import { useState, useEffect } from 'react';
import axios from 'axios';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { TrendingUp, TrendingDown, Info } from 'lucide-react';
import './App.css';

// In production, the API URL will be provided via environment variables.
// For static site hosting like Render, we use VITE_ prefix.
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

interface PricePoint {
  date: string;
  price: number;
  isPrediction?: boolean;
}

interface CommodityData {
  commodity: string;
  unit: string;
  history: PricePoint[];
  predictions: PricePoint[];
}

function App() {
  const [commodities, setCommodities] = useState<string[]>([]);
  const [selected, setSelected] = useState<string>('');
  const [data, setData] = useState<CommodityData | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    axios.get(`${API_BASE_URL}/api/commodities`)
      .then(res => {
        setCommodities(res.data);
        if (res.data.length > 0) setSelected(res.data[0]);
      })
      .catch(err => console.error("Error fetching commodities:", err));
  }, []);

  useEffect(() => {
    if (selected) {
      setLoading(true);
      axios.get(`${API_BASE_URL}/api/prices/${encodeURIComponent(selected)}`)
        .then(res => {
          setData(res.data);
          setLoading(false);
        })
        .catch((err) => {
          console.error("Error fetching price data:", err);
          setLoading(false);
        });
    }
  }, [selected]);

  const chartData = data ? [
    ...data.history.map(d => ({ ...d, type: 'Historical' })),
    ...data.predictions.map(d => ({ ...d, type: 'Prediction' }))
  ] : [];

  const currentPrice = data?.history[data.history.length - 1]?.price;
  const predictedPrice = data?.predictions[data.predictions.length - 1]?.price;
  const percentChange = currentPrice && predictedPrice 
    ? ((predictedPrice - currentPrice) / currentPrice) * 100 
    : 0;

  return (
    <div className="container">
      <header className="header">
        <h1>PH Price Predictor</h1>
        <div style={{ display: 'flex', gap: '8px', color: '#64748b' }}>
          <Info size={20} />
          <span>WFP Open Data</span>
        </div>
      </header>

      <div className="controls">
        <select value={selected} onChange={(e) => setSelected(e.target.value)}>
          {commodities.map(c => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="card" style={{ textAlign: 'center' }}>Loading historical data...</div>
      ) : data && (
        <>
          <div className="stats-grid">
            <div className="card stat-card">
              <div className="stat-value">₱{currentPrice?.toFixed(2)}</div>
              <div className="stat-label">Current Avg Price ({data.unit})</div>
            </div>
            <div className="card stat-card">
              <div className={`stat-value ${percentChange > 0 ? 'prediction-up' : 'prediction-down'}`}>
                {percentChange > 0 ? <TrendingUp size={24} style={{ marginRight: 8 }} /> : <TrendingDown size={24} style={{ marginRight: 8 }} />}
                {Math.abs(percentChange).toFixed(1)}%
              </div>
              <div className="stat-label">6-Month Forecast Trend</div>
            </div>
          </div>

          <div className="card">
            <h3>Price Trend & Prediction</h3>
            <div className="chart-container">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis 
                    dataKey="date" 
                    tickFormatter={(str) => {
                      const date = new Date(str);
                      return isNaN(date.getTime()) ? '' : date.getFullYear().toString();
                    }}
                    minTickGap={50}
                    stroke="#94a3b8"
                  />
                  <YAxis stroke="#94a3b8" tickFormatter={(val) => `₱${val}`} />
                  <Tooltip 
                    contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                    formatter={(val: number) => [`₱${val.toFixed(2)}`, 'Price']}
                  />
                  <Legend verticalAlign="top" height={36}/>
                  <Line 
                    name="Historical"
                    type="monotone" 
                    dataKey="price" 
                    data={data.history}
                    stroke="#0038a8" 
                    strokeWidth={3} 
                    dot={false}
                    activeDot={{ r: 6 }}
                  />
                  <Line 
                    name="Prediction"
                    type="monotone" 
                    dataKey="price" 
                    data={data.predictions}
                    stroke="#ce1126" 
                    strokeWidth={3} 
                    strokeDasharray="5 5"
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default App;
