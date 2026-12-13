/**
 * PahadPulse AI 2.0 — Dirty Dozen Firestore Rules Verification Suite
 * Designed for @firebase/rules-unit-testing against Firestore Emulator.
 */

export const DIRTY_DOZEN_PAYLOADS = [
  {
    name: '1. Self-Assigned Admin Role on Signup',
    path: 'users/user_1',
    operation: 'create',
    auth: { uid: 'user_1', email: 'farmer@example.com', email_verified: true },
    payload: { uid: 'user_1', fullName: 'Attacker', email: 'farmer@example.com', role: 'admin', district: 'Nainital', language: 'en', theme: 'light' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '2. Role Escalation on Profile Update',
    path: 'users/user_1',
    operation: 'update',
    auth: { uid: 'user_1', email: 'farmer@example.com', email_verified: true },
    payload: { role: 'admin' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '3. Cross-User PII Read',
    path: 'users/victim_2',
    operation: 'get',
    auth: { uid: 'user_1', email: 'farmer@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '4. Unverified Email Write',
    path: 'user_products/prod_1',
    operation: 'create',
    auth: { uid: 'user_1', email: 'farmer@example.com', email_verified: false },
    payload: { id: 'prod_1', ownerId: 'user_1', visibility: 'private', name: 'Apples', category: 'Fruit', district: 'Nainital', unit: 'kg', currentPrice: 120 },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '5. Email Spoofing Admin Write',
    path: 'products/prod_sys',
    operation: 'create',
    auth: { uid: 'spoof', email: 'vanshikagarg.20744@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '6. Shadow Ghost Field Injection',
    path: 'profit_calculations/calc_1',
    operation: 'create',
    auth: { uid: 'user_1', email: 'farmer@example.com', email_verified: true },
    payload: { ownerId: 'user_1', product: 'Apples', district: 'Nainital', quantityKg: 100, estimatedProfit: 4000, profitMarginPct: 25, breakEvenPrice: 80, isApproved: true },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '7. Path Variable ID Poisoning',
    path: 'user_products/invalid$id..slash',
    operation: 'create',
    auth: { uid: 'user_1', email: 'farmer@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '8. Client Backdated Timestamp Forgery',
    path: 'saved_reports/rep_1',
    operation: 'create',
    auth: { uid: 'user_1', email: 'farmer@example.com', email_verified: true },
    payload: { ownerId: 'user_1', title: 'Report', reportType: 'market', district: 'Almora', summary: 'Test', modelSource: 'Sample', createdAt: new Date('2020-01-01') },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '9. OwnerId Hijack on Notification Update',
    path: 'notifications/notif_1',
    operation: 'update',
    auth: { uid: 'user_1', email: 'farmer@example.com', email_verified: true },
    payload: { ownerId: 'victim_2', read: true },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '10. Unscoped Blanket List Query',
    path: 'notifications',
    operation: 'list',
    auth: { uid: 'user_1', email: 'farmer@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '11. Orphaned Chat Message in Foreign Session',
    path: 'chat_sessions/victim_session/messages/msg_1',
    operation: 'create',
    auth: { uid: 'user_1', email: 'farmer@example.com', email_verified: true },
    payload: { ownerId: 'user_1', sender: 'user', content: 'Hello' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '12. Unbounded Array Exhaustion',
    path: 'users/user_1',
    operation: 'update',
    auth: { uid: 'user_1', email: 'farmer@example.com', email_verified: true },
    payload: { preferredProducts: Array.from({ length: 25 }, (_, i) => `Product-${i}`) },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '13. Cross-User Market Observation Update',
    path: 'market_prices/obs_victim',
    operation: 'update',
    auth: { uid: 'attacker_1', email: 'attacker@example.com', email_verified: true },
    payload: { ownerId: 'victim_2', pricePerKg: 999 },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '14. Cross-User Market Observation Delete',
    path: 'market_prices/obs_victim',
    operation: 'delete',
    auth: { uid: 'attacker_1', email: 'attacker@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '15. Cross-User Profit Calculation Update',
    path: 'profit_calculations/calc_victim',
    operation: 'update',
    auth: { uid: 'attacker_1', email: 'attacker@example.com', email_verified: true },
    payload: { ownerId: 'victim_2', quantityKg: 500, breakEvenPrice: 20 },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '16. Cross-User Profit Calculation Delete',
    path: 'profit_calculations/calc_victim',
    operation: 'delete',
    auth: { uid: 'attacker_1', email: 'attacker@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED'
  }
];
