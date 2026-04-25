import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { parse } from 'csv-parse';
import { fileURLToPath } from 'url';
import * as ss from 'simple-statistics';
import axios from 'axios';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());

const DATA_URL = 'https://raw.githubusercontent.com/NeoGregorio/commodity-predict/main/wfp_food_prices_phl.csv';
const DATA_DIR = path.join(process.cwd(), 'public/data');
const DATA_FILE = path.join(DATA_DIR, 'prices.csv');

interface PriceRecord {
  date: string;
  admin1: string;
  commodity: string;
  unit: string;
  price: number;
  pricetype: string;
}

let priceData: PriceRecord[] = [];

async function downloadData() {
  if (fs.existsSync(DATA_FILE)) return;
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  try {
    const response = await axios({ url: DATA_URL, method: 'GET', responseType: 'stream' });
    const writer = fs.createWriteStream(DATA_FILE);
    response.data.pipe(writer);
    return new Promise((resolve, reject) => {
      writer.on('finish', resolve);
      writer.on('error', reject);
    });
  } catch (error) {
    console.error('Download error:', error);
  }
}

async function loadData() {
  await downloadData();
  const records: PriceRecord[] = [];
  return new Promise<void>((resolve, reject) => {
    fs.createReadStream(DATA_FILE)
      .pipe(parse({ columns: true, skip_empty_lines: true, relax_column_count: true }))
      .on('data', (row) => {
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
        resolve();
      })
      .on('error', reject);
  });
}

let dataLoaded = false;

app.get('/api/commodities', async (req, res) => {
  if (!dataLoaded) { await loadData(); dataLoaded = true; }
  const commodities = [...new Set(priceData.map(d => d.commodity))].sort();
  res.json(commodities);
});

app.get('/api/prices/:commodity', async (req, res) => {
  if (!dataLoaded) { await loadData(); dataLoaded = true; }
  const { commodity } = req.params;
  const filtered = priceData
    .filter(d => d.commodity === commodity && d.pricetype === 'Retail')
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  if (filtered.length === 0) return res.status(404).json({ error: 'Not found' });

  const aggregated: Record<string, { date: string, price: number, count: number }> = {};
  filtered.forEach(d => {
    if (!aggregated[d.date]) aggregated[d.date] = { date: d.date, price: 0, count: 0 };
    aggregated[d.date].price += d.price;
    aggregated[d.date].count += 1;
  });

  const history = Object.values(aggregated).map(d => ({ date: d.date, price: d.price / d.count }));
  const regressionData = history.map(d => [new Date(d.date).getTime(), d.price]);
  const regressionLine = ss.linearRegression(regressionData);
  const regressionFn = ss.linearRegressionLine(regressionLine);

  const lastDate = new Date(history[history.length - 1].date);
  const predictions = [];
  for (let i = 1; i <= 6; i++) {
    const nextDate = new Date(lastDate);
    nextDate.setMonth(lastDate.getMonth() + i);
    predictions.push({
      date: nextDate.toISOString().split('T')[0],
      price: regressionFn(nextDate.getTime()),
      isPrediction: true
    });
  }

  res.json({ commodity, unit: filtered[0].unit, history, predictions });
});

// Vercel serverless functions handle export default app
export default app;
