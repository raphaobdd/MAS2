export const metrics = [
  { key: "assets", value: "1,284", change: "+12.8%" },
  { key: "findings", value: "47", change: "-8.2%" },
  { key: "assessments", value: "24", change: "+4" },
  { key: "agents", value: "4", change: "●" },
] as const;
export const severity = [
  { key: "critical", value: 5, color: "#ef4444" },
  { key: "high", value: 12, color: "#f97316" },
  { key: "medium", value: 19, color: "#f59e0b" },
  { key: "low", value: 11, color: "#427bff" },
] as const;
export const posture = [
  { day: "01", value: 68 },
  { day: "05", value: 72 },
  { day: "09", value: 70 },
  { day: "13", value: 76 },
  { day: "17", value: 74 },
  { day: "21", value: 81 },
  { day: "25", value: 79 },
  { day: "29", value: 84 },
];
export const agents = [
  { key: "orchestrator", activity: [5, 8, 6, 9, 7, 10, 8] },
  { key: "security", activity: [3, 6, 5, 8, 7, 9, 8] },
  { key: "validation", activity: [5, 4, 7, 6, 8, 7, 9] },
  { key: "report", activity: [2, 4, 3, 5, 4, 6, 5] },
] as const;
export const activity = [
  { key: "scan", category: "assessment", time: "2 min" },
  { key: "finding", category: "finding", time: "18 min" },
  { key: "asset", category: "asset", time: "1 h" },
  { key: "report", category: "report", time: "3 h" },
] as const;
export const assets = [
  {
    name: "api.production.example",
    type: "API",
    environment: "Production",
    criticality: "Critical",
    status: "Monitored",
  },
  {
    name: "web.enterprise.example",
    type: "Web",
    environment: "Production",
    criticality: "High",
    status: "Monitored",
  },
  {
    name: "gateway-internal-01",
    type: "Network",
    environment: "Internal",
    criticality: "High",
    status: "Pending",
  },
  {
    name: "customer-portal",
    type: "Web",
    environment: "Staging",
    criticality: "Medium",
    status: "Monitored",
  },
  {
    name: "core-services",
    type: "Code",
    environment: "Development",
    criticality: "Medium",
    status: "Pending",
  },
];
export const assessments = [
  {
    name: "Production API review",
    target: "api.production.example",
    status: "Completed",
    progress: 100,
    date: "Nov 24, 2026",
  },
  {
    name: "Customer portal baseline",
    target: "customer-portal",
    status: "In review",
    progress: 72,
    date: "Nov 22, 2026",
  },
  {
    name: "Network surface inventory",
    target: "gateway-internal-01",
    status: "Planned",
    progress: 0,
    date: "Nov 20, 2026",
  },
];
export const findings = [
  {
    id: "FND-1042",
    title: "Outdated TLS configuration",
    asset: "api.production.example",
    severity: "Critical",
    status: "Open",
  },
  {
    id: "FND-1038",
    title: "Missing security headers",
    asset: "web.enterprise.example",
    severity: "High",
    status: "In review",
  },
  {
    id: "FND-1031",
    title: "Overly broad access policy",
    asset: "gateway-internal-01",
    severity: "Medium",
    status: "Open",
  },
  {
    id: "FND-1024",
    title: "Verbose error response",
    asset: "customer-portal",
    severity: "Low",
    status: "Resolved",
  },
];
export const reports = [
  {
    name: "Executive security overview",
    type: "Executive",
    date: "Nov 24, 2026",
    status: "Ready",
  },
  {
    name: "API assessment details",
    type: "Technical",
    date: "Nov 22, 2026",
    status: "Draft",
  },
];
export const connectors = [
  {
    name: "Cloud infrastructure",
    environment: "Production",
    status: "Coming soon",
  },
  {
    name: "Source repositories",
    environment: "Development",
    status: "Coming soon",
  },
  { name: "Network perimeter", environment: "Internal", status: "Coming soon" },
];
