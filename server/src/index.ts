import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { parse } from 'csv-parse';
import { fileURLToPath } from 'url';
import * as ss from 'simple-statistics';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

interface PriceRecord {
  date: string;
  admin1: string;
  commodity: string;
  unit: string;
  price: number;
  pricetype: string;
}

let priceData: PriceRecord[] = [];

const loadData = () => {
  const filePath = path.join(__dirname, '../../data/prices.csv');
  const records: PriceRecord[] = [];
  
  return new Promise<void>((resolve, reject) => {
    fs.createReadStream(filePath)
      .pipe(parse({ 
        columns: true, 
        skip_empty_lines: true,
        relax_column_count: true 
      }))
      .on('data', (row) => {
        // Skip rows that are metadata (start with #)
        if (row.date.startsWith('#')) return;
        
        records.push({
          date: row.date,
          admin1: row.admin1,
          commodity: row.commodity,
          unit: row.unit,
          price: parseFloat(row.price),
          pricetype: row.pricetype
        });
      })
      .on('end', () => {
        priceData = records;
        console.log(`Loaded ${priceData.length} records.`);
        resolve();
      })
      .on('error', reject);
  });
};

app.get('/api/commodities', (req, res) => {
  const commodities = [...new Set(priceData.map(d => d.commodity))].sort();
  res.json(commodities);
});

app.get('/api/prices/:commodity', (req, res) => {
  const { commodity } = req.params;
  const filtered = priceData
    .filter(d => d.commodity === commodity && d.pricetype === 'Retail')
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  if (filtered.length === 0) {
    return res.status(404).json({ error: 'Commodity not found' });
  }

  // Aggregate by date (average price across regions if multiple exist)
  const aggregated: Record<string, { date: string, price: number, count: number }> = {};
  filtered.forEach(d => {
    if (!aggregated[d.date]) {
      aggregated[d.date] = { date: d.date, price: 0, count: 0 };
    }
    aggregated[d.date].price += d.price;
    aggregated[d.date].count += 1;
  });

  const history = Object.values(aggregated).map(d => ({
    date: d.date,
    price: d.price / d.count
  }));

  // Prediction Logic
  // Convert dates to numeric (timestamp) for regression
  const regressionData = history.map(d => [new Date(d.date).getTime(), d.price]);
  const regressionLine = ss.linearRegression(regressionData);
  const regressionFn = ss.linearRegressionLine(regressionLine);

  // Predict for the next 6 months
  const lastDate = new Date(history[history.length - 1].date);
  const predictions = [];
  for (let i = 1; i <= 6; i++) {
    const nextDate = new Date(lastDate);
    nextDate.setMonth(lastDate.getMonth() + i);
    const timestamp = nextDate.getTime();
    predictions.push({
      date: nextDate.toISOString().split('T')[0],
      price: regressionFn(timestamp),
      isPrediction: true
    });
  }

  res.json({
    commodity,
    unit: filtered[0].unit,
    history,
    predictions
  });
});

loadData().then(() => {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}).catch(err => {
  console.error('Failed to load data', err);
});
