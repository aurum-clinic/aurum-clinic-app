// Importe as funções que você precisa dos SDKs que você precisa
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics"; // Para Google Analytics
import { getFirestore } from "firebase/firestore"; // Para Cloud Firestore
import { getAuth } from "firebase/auth";           // Para Firebase Authentication

// Suas configurações de aplicativo web do Firebase (COPIADAS DIRETAMENTE DO CONSOLE)
const firebaseConfig = {
  apiKey: "AIzaSyAwF8ydX_cMJpZdrMp-g7OPuT4_nwHnv7w",
  authDomain: "aurum-clinic.firebaseapp.com",
  projectId: "aurum-clinic",
  storageBucket: "aurum-clinic.firebasestorage.app",
  messagingSenderId: "321263465425",
  appId: "1:321263465425:web:0bb6b02405fadd6e41e6f0",
  measurementId: "G-6DQT8Y6BE7" // Seu ID de medição do Google Analytics
};

// Inicialize o Firebase
const app = initializeApp(firebaseConfig);

// Inicialize os serviços do Firebase que você vai usar
export const analytics = getAnalytics(app); // Inicializa e exporta o Analytics
export const db = getFirestore(app);       // Inicializa e exporta o Firestore
export const auth = getAuth(app);           // Inicializa e exporta o Authentication

export default app; // Opcional: exportar o 'app' principal também
