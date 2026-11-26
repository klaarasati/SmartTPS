import { readFirebaseData } from "../firebase/firebaseDatabase.js";

export async function getAllTPS(env) {
  const data = await readFirebaseData(env, "tps");

  return {
    success: true,
    message: "Data TPS berhasil diambil dari Firebase",
    data: data || {},
    timestamp: new Date().toISOString(),
  };
}
