const SERVER_ONLY = { error: "Disponible en Modo Servidor" };
export async function saveSettingAction() { return SERVER_ONLY; }
export async function testGooglePlacesApiKeyAction() { return SERVER_ONLY; }
export async function getGlobalApiUsageAction() { return { used: 0, limit: 0 }; }
export async function resetApplicationAction() { return SERVER_ONLY; }
