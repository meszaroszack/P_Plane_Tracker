import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import flightsRouter from './routes/flights';
import healthRouter from './routes/health';
import photoRouter from './routes/photo';
import { config } from './utils/config';

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/flights', flightsRouter);
app.use('/api/health', healthRouter);
app.use('/api/photo', photoRouter);

// Serve built frontend if present. In Railway we run `npm run build` which
// builds the frontend into frontend/dist and this backend serves it.
const frontendDist = path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
  console.log(`[server] Serving frontend from ${frontendDist}`);
} else {
  app.get('/', (_req, res) => {
    res.type('text/plain').send(
      'Plane Tracker backend is running. Frontend build not found (dev mode?).',
    );
  });
}

app.listen(config.port, () => {
  console.log(`[server] listening on :${config.port}`);
  console.log(
    `[server] home=(${config.home.latitude}, ${config.home.longitude}) radius=${config.home.radiusMiles}mi provider=${config.provider}`,
  );
});
