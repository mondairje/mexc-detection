# MEXC Market Manipulation Detection System - Design Guidelines

## Design Approach
**System:** Material Design with Linear-inspired minimalism
**Rationale:** Data-dense research application requiring clear information hierarchy, real-time updates, and efficient workspace layouts. Material Design provides robust data visualization patterns while Linear's typography and spacing create focus.

## Core Design Principles
1. **Information First:** Maximize data visibility, minimize decorative elements
2. **Real-time Clarity:** Instant visual feedback for alerts and market changes
3. **Scan-optimized Layout:** Quick pattern recognition across multiple data streams
4. **Hierarchical Alerts:** Critical warnings immediately visible without overwhelming

---

## Typography System

**Primary Font:** Inter (via Google Fonts)
**Monospace Font:** JetBrains Mono (for numerical data, timestamps, prices)

**Hierarchy:**
- Dashboard Title: text-2xl font-semibold
- Section Headers: text-lg font-medium
- Data Labels: text-sm font-medium uppercase tracking-wide
- Primary Data (prices, volumes): text-base font-mono font-medium
- Secondary Data (timestamps, percentages): text-sm font-mono
- Alert Messages: text-base font-medium
- Table Headers: text-xs font-semibold uppercase tracking-wider
- Body Text: text-sm

---

## Layout System

**Spacing Units:** Tailwind units of 2, 4, 6, 8, 12, 16 (p-2, m-4, gap-6, etc.)

**Grid Structure:**
- Main dashboard: Full-width layout with fixed sidebar (w-64) + fluid content area
- Content area: Grid-based panels (grid-cols-1 lg:grid-cols-2 xl:grid-cols-3)
- Data tables: Full-width containers with horizontal scroll on overflow
- Chart sections: 2:1 aspect ratio containers

**Container Strategy:**
- Sidebar: Fixed 256px width, full viewport height, sticky navigation
- Main content: max-w-full with px-6 py-8 padding
- Cards/Panels: Consistent p-6 internal padding
- Data grids: gap-4 between cards, gap-6 between major sections

---

## Component Library

### Navigation & Layout
**Sidebar Navigation:**
- Fixed left sidebar with icon + label navigation items
- Active state: Distinct visual treatment without background fill
- Sections: Dashboard, Active Alerts, Coin Monitor, History, Settings
- Compact mode toggle for icon-only view

**Top Bar:**
- Status indicator (WebSocket connection, data refresh timestamp)
- Global search for coins/symbols
- Alert count badge
- User settings menu

### Data Display Components

**Coin Monitoring Cards:**
- Compact card layout (rounded-lg border)
- Header: Coin symbol + market pair (font-mono, prominent)
- 3-column metric grid: Spot Volume | Futures OI | Risk Score
- Mini sparkline chart showing 15min volume trend
- Status badge (Watching / Alert / Normal)
- Footer: "Listed: 3 days ago" timestamp

**Alert Feed:**
- Timeline-style vertical list
- Priority-based visual hierarchy (Critical / High / Medium)
- Alert type icon + timestamp + coin symbol
- Expandable details with metric snapshots
- Dismiss/Archive actions

**Data Tables:**
- Sortable columns with clear header indicators
- Monospace font for all numerical data
- Row hover state for selection clarity
- Sticky header on scroll
- Compact row height (h-12) for information density
- Zebra striping for readability

**Real-time Charts:**
- Volume surge timeline (24h view with 5min intervals)
- Spot vs Futures correlation scatter plot
- Order book depth visualization (vertical bar chart)
- Open Interest trend line
- All charts: Minimal axes, clear data points, no gridline clutter

**Metrics Dashboard:**
- 4-column stat grid (2x2 on tablet, 1x4 on mobile)
- Large metric number (text-3xl font-mono)
- Small label above (text-xs uppercase)
- Percentage change indicator with directional arrow
- Compact spacing (p-4 per metric card)

### Forms & Inputs

**Configuration Panel:**
- Labeled input groups with clear hierarchy
- Number inputs for thresholds (Volume multiplier: 5x, OI surge: 300%)
- Toggle switches for alert types
- Multi-select for coin filters
- Form spacing: gap-6 between groups, gap-3 between inputs

**Search & Filters:**
- Instant search with debounce
- Filter chips (removable tags) for active filters
- Dropdown selects for timeframe, market type
- Clear all filters action

### Alerts & Notifications

**Alert Banner (Critical):**
- Full-width sticky banner at top of content area
- Prominent without obstructing data
- Clear close action
- Multiple alerts: Stacked with max-height and scroll

**Toast Notifications:**
- Bottom-right positioned (fixed)
- Auto-dismiss after 8 seconds for non-critical
- Manual dismiss for critical alerts
- Max 3 visible at once, others queued

### Status Indicators
- Connection status: Small dot indicator (h-2 w-2 rounded-full) with pulse animation
- Data freshness: "Updated 3s ago" text labels
- Risk level: Badge component with text label (CRITICAL, HIGH, MEDIUM, LOW)
- Trend arrows: SVG icons for up/down/neutral movements

---

## Icon System
**Library:** Heroicons (via CDN)
**Usage:**
- Sidebar navigation: 20px icons
- Alert types: 16px icons
- Status indicators: 12px icons
- Trend indicators: 16px directional arrows
- Table actions: 16px icons

---

## Animations
**Minimal & Purposeful:**
- Connection pulse: Subtle scale animation for WebSocket status dot
- New alert: Slide-in from right (200ms ease-out)
- Data refresh: Subtle opacity pulse on updated values (150ms)
- Chart updates: Smooth transitions (300ms) for line/bar changes
- NO scroll animations, NO decorative movements

---

## Page-Specific Layouts

**Main Dashboard:**
- 3-column layout: Alert feed (25%) | Monitored coins grid (50%) | Top movers (25%)
- Above-the-fold: 4 key metrics + active alert count
- Scrollable sections independently

**Coin Detail View:**
- 2-column split: Charts (65%) | Metrics sidebar (35%)
- Chart stack: Volume + Price + OI (vertical arrangement)
- Sidebar: Static metrics, timeline, related alerts
- Full-width order book visualization below charts

**Alert History:**
- Single-column timeline with date separators
- Filters sidebar (left, w-64)
- Exportable data table view toggle

**Settings:**
- 2-column form layout (labels left, inputs right)
- Grouped sections with clear visual separation (gap-8)
- Save/Reset actions sticky at bottom

---

## Responsive Behavior
- **Desktop (1280px+):** Full multi-column layouts as specified
- **Tablet (768-1279px):** 2-column max, sidebar collapses to icon-only
- **Mobile (<768px):** Single column, hamburger menu, cards stack vertically, tables horizontal scroll with touch gestures

---

## Production Notes
- Prioritize table performance with virtualized scrolling for 100+ rows
- WebSocket connection status always visible
- All timestamps display in user's local timezone with UTC option
- Data refresh rates: Real-time for alerts, 5-second polling for metrics
- Offline handling: Clear "Connection Lost" state with reconnect action