export function getHealth() {
  return {
    success: true,
    message: "SmartTPS Backend aktif",
    timestamp: new Date().toISOString(),
  };
}
