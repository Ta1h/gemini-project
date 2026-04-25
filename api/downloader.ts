import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_URL = 'https://raw.githubusercontent.com/NeoGregorio/commodity-predict/main/wfp_food_prices_phl.csv';
const DATA_DIR = path.join(__dirname, '../../data');
const DATA_FILE = path.join(DATA_DIR, 'prices.csv');

export async function downloadData() {
  if (fs.existsSync(DATA_FILE)) {
    console.log('Data file already exists. Skipping download.');
    return;
  }

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  console.log('Downloading data from:', DATA_URL);
  try {
    const response = await axios({
      url: DATA_URL,
      method: 'GET',
      responseType: 'stream',
    });

    const writer = fs.createWriteStream(DATA_FILE);
    response.data.pipe(writer);

    return new Promise((resolve, reject) => {
      writer.on('finish', resolve);
      writer.on('error', reject);
    });
  } catch (error) {
    console.error('Error downloading data:', error);
    throw error;
  }
}

const isMain = import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}`;
// For ts-node, we might need a different check or just run it.
downloadData().then(() => console.log('Download attempt finished.')).catch(console.error);
