export function getCorsOptions() {
  return {
    origin: [
      process.env.WEB_ORIGIN ?? 'http://localhost:5173',
      process.env.MOBILE_WEB_ORIGIN ?? 'http://localhost:8081',
    ],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  };
}
