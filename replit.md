# MEXC Market Manipulation Detection System

## Overview

This is a real-time cryptocurrency market monitoring platform that tracks trading activity on the MEXC exchange to detect potential market manipulation patterns. The system analyzes multiple data streams including price movements, volume surges, open interest changes, and orderbook imbalances to identify suspicious activities like pump-and-dump schemes. It provides a dashboard interface with alerts, charts, and configurable detection thresholds to help users monitor meme coins and low-cap cryptocurrencies during their spot-to-futures transition phases.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

**Framework**: React with TypeScript, using Vite as the build tool

**Routing**: Client-side routing via Wouter (lightweight alternative to React Router)

**State Management**: 
- TanStack Query (React Query) for server state and API data caching
- Local component state with React hooks for UI interactions
- WebSocket connection for real-time market data updates

**UI Component Library**: shadcn/ui built on Radix UI primitives with Tailwind CSS styling

**Design System**: Material Design with Linear-inspired minimalism, using Inter for typography and JetBrains Mono for numerical data

**Data Visualization**: Recharts library for price charts, volume charts, open interest charts, and orderbook visualizations

### Backend Architecture

**Framework**: Express.js (Node.js) with TypeScript

**API Pattern**: RESTful API for CRUD operations with WebSocket support for real-time data broadcasting

**Real-Time Communication**: 
- WebSocket server for pushing live market updates to connected clients
- MEXC exchange WebSocket client for receiving ticker data and market information
- Broadcast mechanism to relay updates from MEXC to all connected frontend clients

**Risk Scoring Engine**: Advanced algorithm that calculates suspicion scores (0-10) with 6 detection signals:
- Volume Z-Score (statistical anomaly detection, threshold >4)
- OI Velocity (Open Interest surge >250% in 15 min)
- Orderbook bid/ask ratio imbalance (threshold >3:1)
- Funding Rate Divergence (spread >0.02 between spot implied and perpetual)
- Price Momentum (rapid acceleration detection)
- Coordinated Activity Detection (correlated OI/price movement)

**Manipulation Phase Detection**: Real-time phase tracking system:
- `accumulation` - Pre-listing buy pressure detected
- `pump` - Rapid price acceleration with high volume
- `distribution` - Selling while maintaining price
- `dump` - Simultaneous spot sell + futures position closing
- `normal` - No suspicious activity detected

**Action Signal System**: Trading signals based on detection:
- `BUY` - Favorable entry conditions detected
- `SELL` - Exit signal based on dump detection
- `WATCH` - Elevated activity requiring monitoring
- `HOLD` - No actionable signal

**Alert System**: Multi-priority alert generation (Critical, High, Medium, Low) triggered by:
- PUMP_DETECTED - Pump phase with critical priority
- DUMP_DETECTED - Dump phase with critical priority
- COORDINATED_ACTIVITY - Cross-market coordination detected
- ACCUMULATION_PHASE - Pre-pump accumulation patterns
- Volume surges exceeding baseline thresholds
- Price spikes/crashes
- Open interest anomalies
- High composite risk scores
- New futures listings
- 5-minute alert cooldown per coin to prevent spam

**Two-Tier Monitoring System**:
- Light Scanner: Monitors ALL MEXC futures coins (~500+) with minimal memory footprint
  - Stores only current/previous price and volume per coin (~40 bytes each)
  - Scans every 30 seconds for suspicious spikes
  - Promotion thresholds: >10% price spike or >300% volume spike
  - Requires 2 consecutive spikes to promote to deep monitoring
- Deep Monitor: Full analysis of up to 200 coins with history arrays
  - Stores price/volume/OI history (last 50 data points per coin)
  - Full risk scoring and manipulation phase detection
  - Auto-demotion after 24 hours of normal activity (suspicion score <3)
- API endpoint /api/scan-stats returns monitoring coverage
- Dashboard shows Two-Tier Monitoring card with progress bar

**Performance Optimizations**:
- API pagination: /api/coins defaults to 50 coins (max 100) to prevent memory overload
- /api/coins/suspicious endpoint for filtering high-risk coins with suspicion scores >= 5
- New coin detection limited to futures-only coins with 100 coin cap
- Internal MEXC client uses 1000 coin limit for full dataset access
- Error handling with exponential backoff for rate-limited MEXC API requests
- SQL JOIN queries with aggregation instead of N+1 loops (API response time: 3-4ms)
- Futures-only filtering enforced at database level with `WHERE has_futures = true`

**Real-Time Open Interest Tracking**:
- 10-second API polling of MEXC futures ticker endpoint (WebSocket requires auth)
- Bulk OI data fetch from `https://contract.mexc.com/api/v1/contract/ticker`
- Automatic cache updates for all monitored futures symbols
- Broadcast updates to connected WebSocket clients

### Data Storage

**Database**: PostgreSQL (configured via DATABASE_URL environment variable)

**ORM**: Drizzle ORM for type-safe database queries and schema management

**Schema Design**:
- `users` - Authentication and user management
- `coins` - Cryptocurrency metadata (symbol, name, listing dates, futures availability)
- `coinMetrics` - Time-series market data (price, volume, OI, risk scores, historical data arrays)
- `alerts` - Alert history with priority levels, types, and dismissal status
- `settings` - User-configurable detection thresholds and monitoring preferences

**Session Management**: PostgreSQL-backed sessions using connect-pg-simple

**Data Patterns**:
- Historical metrics stored as JSONB arrays for efficient time-series queries
- Metrics include price history (last 50 data points), volume history, OI history
- Calculated fields include Z-scores, percentage changes, and score breakdowns

### External Dependencies

**MEXC Exchange API**: 
- WebSocket connection for real-time ticker data
- REST API for orderbook depth and futures market data
- Monitors new coin listings and futures contract launches

**Third-Party Services**:
- Google Fonts (Inter, JetBrains Mono) for typography
- No payment processors or external authentication services currently integrated

**Build & Development Tools**:
- ESBuild for server bundling
- Vite for client bundling with HMR
- TypeScript compiler for type checking
- Drizzle Kit for database migrations

**Notable Libraries**:
- ws (WebSocket) for real-time connections
- date-fns for timestamp formatting
- zod for schema validation
- react-hook-form with zod resolver for form handling

### Frontend Pages

- **Dashboard** (/) - Overview with stats and recent alerts
- **Active Alerts** (/alerts) - Live alert feed with dismissal options
- **Suspicious Coins** (/suspicious) - Filtered view of coins with high suspicion scores
- **Coin Monitor** (/coins) - All tracked coins with search/filter
- **Coin Detail** (/coins/:id) - Individual coin metrics and history
- **History** (/history) - Alert history log
- **Settings** (/settings) - Configure detection thresholds