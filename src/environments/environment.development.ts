export const environment = {
  production: false,
  // المنفذ الفعلي للباك إند المحلي (والبديل عبر HTTP هو http://localhost:5275/api)
  apiBaseUrl: 'https://localhost:7046/api',
} as const;