import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { GoogleGenAI } from '@google/genai';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, User as FirebaseUser } from 'firebase/auth';
import { collection, getDocs, doc, addDoc, setDoc, deleteDoc, query, orderBy } from 'firebase/firestore';
import { auth, db } from './firebase'; // Importando do novo arquivo de configuração
import {
  UserCircleIcon,
  CalendarDaysIcon,
  UsersIcon,
  CurrencyDollarIcon,
  BanknotesIcon,
  ChartBarIcon,
  PencilIcon,
  TrashIcon,
  XMarkIcon,
  PlusIcon,
  CheckCircleIcon,
  EllipsisVerticalIcon,
  ClockIcon,
  DocumentPlusIcon,
  DocumentTextIcon,
  ArrowPathIcon,
  ClipboardDocumentListIcon,
  SparklesIcon,
  HomeIcon,
  ArrowUpRightIcon,
  ArrowDownLeftIcon,
  XCircleIcon,
} from './Icons';

// --- GEMINI API INITIALIZATION ---
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });

// --- TYPE DEFINITIONS ---
type View = 'dashboard' | 'agenda' | 'pacientes' | 'financeiro' | 'fluxo_caixa' | 'relatorios' | 'atividades';
type AccountId = 'caixa_fisico' | 'banco';
type User = 'Thales' | 'Dra. Amanda';

// --- FIREBASE USER MAPPING ---
// Mapeia os nomes de usuário para e-mails para autenticação com o Firebase.
// VOCÊ DEVE CRIAR ESSES USUÁRIOS NO PAINEL DO FIREBASE AUTHENTICATION.
const USER_EMAIL_MAP: Record<User, string> = {
  'Thales': 'thales@aurum.clinic',
  'Dra. Amanda': 'amanda@aurum.clinic'
};

interface Professional {
  id: number;
  name: string;
  commissionModel: 'percentage' | 'fixed_commission';
  commissionValue: number;
}

interface Service {
  id: number;
  name: string;
  price: number;
  defaultSupplyCost: number;
  defaultProductCost: number;
}

interface PatientDocument {
    id: number;
    name: string;
    date: string;
}

interface Patient {
  id: string; // ID do Firestore será uma string
  name: string;
  email: string;
  phone: string;
  anamnesis: {
    preExistingConditions: string;
    currentMedications: string;
    previousSurgeries: string;
    allergies: string;
    sleepQuality: string;
    diet: string;
    waterIntake: string;
    physicalActivity: string;
    exams: string;
  };
  medicalHistoryNotes: string;
  customFields: { id: number; label: string; value: string; }[];
  documents?: PatientDocument[];
}


interface PaymentDetails {
  serviceId: number;
  totalValue: number;
  supplyCost: number;
  productCost: number;
  totalCosts: number;
  professionalShare: number;
  clinicShare: number;
  paymentMethod: string;
  currency: 'PYG' | 'BRL' | 'USD';
  exchangeRate?: number;
  cardFee?: number;
  netValue?: number;
}

interface Appointment {
  id: number;
  time: string;
  patientId: string; // Alterado para string para corresponder ao ID do paciente no Firestore
  patientName: string;
  paymentStatus: 'Pendente' | 'Pago' | 'Faltou';
  professionalId?: number;
  roomId?: number;
  paymentDetails?: PaymentDetails;
  notes?: string;
}

interface Transaction {
    id: number;
    date: string;
    description: string;
    category: string;
    type: 'receita' | 'despesa';
    amount: number;
    accountId: AccountId;
    appointmentId?: number;
}

interface ActivityLog {
    id: number;
    timestamp: Date;
    user: string; // Alterado para string para armazenar o email/nome do Firebase User
    action: string;
}

interface FinancialSettings {
    cardFeeCredit: number;
    cardFeeDebit: number;
    exchangeRateBRL: number;
    exchangeRateUSD: number;
}

interface Categories {
    receita: { id: number; name: string; }[];
    despesa: { id: number; name: string; }[];
}

// --- MOCK DATA (Initial State) ---
// Os dados dos pacientes agora virão do Firestore.
// Outros dados permanecem em memória por enquanto.
const initialAppointments: Appointment[] = [];
const initialPatients: Patient[] = [];

const initialProfessionals: Professional[] = [
    { id: 1, name: 'Dra. Amanda', commissionModel: 'percentage', commissionValue: 70 },
    { id: 2, name: 'Fisioterapeuta Ana', commissionModel: 'fixed_commission', commissionValue: 170000 },
];

const initialServices: Service[] = [
    { id: 1, name: 'Consulta com Especialista', price: 400000, defaultSupplyCost: 50000, defaultProductCost: 0 },
    { id: 2, name: 'Sessão de Massagem', price: 300000, defaultSupplyCost: 0, defaultProductCost: 30000 },
];

const initialTransactions: Transaction[] = [
    { id: 1, date: '2024-07-26', description: 'Aluguel - Sala 3', category: 'Aluguel de Salas', type: 'receita', amount: 1500000, accountId: 'banco' },
    { id: 2, date: '2024-07-26', description: 'Conta de Luz - Julho/24', category: 'Contas Fixas', type: 'despesa', amount: 850000, accountId: 'banco' },
];

const initialCategories: Categories = {
    receita: [{ id: 1, name: 'Consultas e Procedimentos' }, { id: 2, name: 'Aluguel de Salas' }],
    despesa: [{ id: 1, name: 'Repasses a Profissionais' }, { id: 2, name: 'Contas Fixas' }, { id: 3, name: 'Insumos' }, { id: 4, name: 'Manutenção' }, {id: 5, name: 'Taxas de Cartão'}],
};

const initialFinancialSettings: FinancialSettings = {
    cardFeeCredit: 5,
    cardFeeDebit: 3,
    exchangeRateBRL: 1450,
    exchangeRateUSD: 7500,
};

// --- HELPER FUNCTIONS ---
const formatCurrency = (value: number, currency: 'PYG' | 'BRL' | 'USD' = 'PYG') => {
    switch (currency) {
        case 'PYG':
            return new Intl.NumberFormat('es-PY', { style: 'currency', currency: 'PYG', maximumFractionDigits: 0 }).format(value);
        case 'BRL':
            return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
        case 'USD':
            return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
    }
};

// --- STYLES ---
const inputStyles = "mt-1 block w-full p-2 border border-slate-300 rounded-md shadow-sm focus:ring-teal-500 focus:border-teal-500 text-slate-900 bg-white";
const formLabelStyles = "block text-sm font-medium text-slate-700";
const buttonStyles = {
  primary: "bg-teal-500 hover:bg-teal-600 text-white font-bold py-2 px-4 rounded-lg transition-colors disabled:bg-slate-400 disabled:cursor-not-allowed",
  secondary: "bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold py-2 px-4 rounded-lg transition-colors disabled:bg-slate-300 disabled:cursor-not-allowed",
  danger: "bg-red-500 hover:bg-red-600 text-white font-bold py-2 px-4 rounded-lg transition-colors",
};

// --- GENERIC COMPONENTS ---
const Modal = ({ children, onClose, title }: { children?: React.ReactNode, onClose: () => void, title: string }) => (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-center">
        <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col">
            <header className="flex justify-between items-center p-4 border-b">
                <h2 className="text-xl font-bold text-slate-800">{title}</h2>
                <button onClick={onClose} className="p-1 rounded-full hover:bg-slate-200">
                    <XMarkIcon className="w-6 h-6 text-slate-600" />
                </button>
            </header>
            <main className="p-6 overflow-y-auto">
                {children}
            </main>
        </div>
    </div>
);

const AnamnesisField = ({ label, value, isEditing, onChange, name }: { label: string, value: string, isEditing: boolean, onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void, name: string }) => (
    <div>
        <label htmlFor={name} className="block text-sm font-medium text-slate-700">{label}</label>
        {isEditing ? (
            <textarea id={name} name={name} value={value} onChange={onChange} className={inputStyles + " min-h-[60px]"} />
        ) : (
            <p className="mt-1 whitespace-pre-wrap bg-slate-50 p-3 rounded-md min-h-[40px] text-slate-800">{value || <span className="text-slate-400">Não informado</span>}</p>
        )}
    </div>
);

// --- MAIN APP COMPONENT ---
function App() {
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [activeUser, setActiveUser] = useState<FirebaseUser | null>(null);
    const [isAuthLoading, setIsAuthLoading] = useState(true);
    
    const [isUserSelection, setIsUserSelection] = useState(false);
    const [currentView, setCurrentView] = useState<View>('dashboard');
    const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
    const [userAttemptingLogin, setUserAttemptingLogin] = useState<User | null>(null);
    const [loginError, setLoginError] = useState('');
    
    // Dados migrados para o Firestore
    const [patients, setPatients] = useState<Patient[]>(initialPatients);
    const [isLoadingPatients, setIsLoadingPatients] = useState(true);

    // Dados que permanecem em memória (anteriormente em usePersistentState)
    const [appointments, setAppointments] = useState<Appointment[]>(initialAppointments);
    const [professionals, setProfessionals] = useState<Professional[]>(initialProfessionals);
    const [services, setServices] = useState<Service[]>(initialServices);
    const [transactions, setTransactions] = useState<Transaction[]>(initialTransactions);
    const [categories, setCategories] = useState<Categories>(initialCategories);
    const [activityLog, setActivityLog] = useState<ActivityLog[]>([]);
    const [financialSettings, setFinancialSettings] = useState<FinancialSettings>(initialFinancialSettings);

    // Gerencia o estado de autenticação com o Firebase
    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, user => {
            setActiveUser(user);
            setIsAuthenticated(!!user);
            setIsAuthLoading(false);
            if (!user) {
                // Se deslogado, volta para a tela inicial
                setIsUserSelection(false);
            }
        });
        return () => unsubscribe();
    }, []);

    // Busca os pacientes do Firestore quando o usuário está autenticado
    useEffect(() => {
        if (isAuthenticated) {
            const fetchPatients = async () => {
                setIsLoadingPatients(true);
                try {
                    const patientsCollection = collection(db, 'patients');
                    const patientsQuery = query(patientsCollection, orderBy('name'));
                    const querySnapshot = await getDocs(patientsQuery);
                    const patientsList = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Patient));
                    setPatients(patientsList);
                } catch (error) {
                    console.error("Erro ao buscar pacientes: ", error);
                } finally {
                    setIsLoadingPatients(false);
                }
            };
            fetchPatients();
        }
    }, [isAuthenticated]);


    const addActivity = useCallback((action: string) => {
        if (!activeUser?.email) return;
        const newActivity: ActivityLog = {
            id: Date.now(),
            timestamp: new Date(),
            user: activeUser.email,
            action,
        };
        setActivityLog(prev => [newActivity, ...prev]);
    }, [activeUser, setActivityLog]);

    const handleLogin = (accountType: 'clinic' | 'personal') => {
        if (accountType === 'clinic') {
            setIsUserSelection(true);
        }
    };

    const handleUserSelect = (user: User) => {
        setUserAttemptingLogin(user);
        setIsPasswordModalOpen(true);
        setLoginError('');
    };
    
    const handlePasswordSubmit = async (password: string) => {
        if (!userAttemptingLogin) return;

        const email = USER_EMAIL_MAP[userAttemptingLogin];
        try {
            await signInWithEmailAndPassword(auth, email, password);
            // onAuthStateChanged irá lidar com a atualização do estado
            addActivity('Fez login no sistema.');
            setIsPasswordModalOpen(false);
            setUserAttemptingLogin(null);
        } catch (error) {
            console.error(error);
            setLoginError('Senha incorreta ou erro de conexão. Tente novamente.');
        }
    };

    const handleLogout = async () => {
        try {
            addActivity(`Fez logout.`);
            await signOut(auth);
            // onAuthStateChanged irá lidar com a atualização do estado
        } catch (error) {
            console.error("Erro ao fazer logout: ", error);
        }
    };
    
    if (isAuthLoading) {
        return <div className="flex items-center justify-center h-screen bg-slate-900 text-white">Carregando...</div>;
    }

    if (!isAuthenticated) {
        if(isUserSelection) {
            return (
                 <>
                    <UserSelectionScreen onSelect={handleUserSelect} />
                    {isPasswordModalOpen && userAttemptingLogin && (
                        <PasswordModal
                            user={userAttemptingLogin}
                            onClose={() => {
                                setIsPasswordModalOpen(false);
                                setUserAttemptingLogin(null);
                                setLoginError('');
                            }}
                            onSubmit={handlePasswordSubmit}
                            error={loginError}
                        />
                    )}
                </>
            );
        }
        return <LoginScreen onLogin={handleLogin} />;
    }
    
    const MainLayout = ({ children }: { children?: React.ReactNode }) => (
        <div className="flex h-screen bg-slate-100 text-slate-800">
            <Sidebar currentView={currentView} setCurrentView={setCurrentView} />
            <div className="flex-1 flex flex-col overflow-hidden">
                <Header activeUser={activeUser} onLogout={handleLogout} currentView={currentView} />
                <main className="flex-1 overflow-x-hidden overflow-y-auto bg-slate-100 p-6">
                    {children}
                </main>
            </div>
        </div>
    );

    const renderView = () => {
        switch (currentView) {
            case 'dashboard': return <DashboardView appointments={appointments} transactions={transactions} logs={activityLog} setCurrentView={setCurrentView} />;
            case 'agenda': return <AgendaView appointments={appointments} setAppointments={setAppointments} patients={patients} professionals={professionals} services={services} addActivity={addActivity} financialSettings={financialSettings} setTransactions={setTransactions} />;
            case 'pacientes': return <PatientsView patients={patients} setPatients={setPatients} addActivity={addActivity} isLoading={isLoadingPatients} />;
            case 'financeiro': return <FinancialConfigView professionals={professionals} setProfessionals={setProfessionals} services={services} setServices={setServices} settings={financialSettings} setSettings={setFinancialSettings} categories={categories} setCategories={setCategories} addActivity={addActivity}/>;
            case 'fluxo_caixa': return <CashFlowView transactions={transactions} setTransactions={setTransactions} categories={categories} addActivity={addActivity} />;
            case 'relatorios': return <ReportsView transactions={transactions} appointments={appointments} professionals={professionals} patients={patients} services={services}/>;
            case 'atividades': return <ActivityLogView logs={activityLog} />;
            default: return <div>Selecione uma opção</div>;
        }
    };

    return <MainLayout>{renderView()}</MainLayout>;
}

// --- SCREENS AND MAJOR COMPONENTS ---

const PasswordModal = ({ user, onClose, onSubmit, error }: { user: User, onClose: () => void, onSubmit: (password: string) => void, error: string }) => {
    const [password, setPassword] = useState('');

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSubmit(password);
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-60 z-50 flex justify-center items-center">
            <div className="bg-slate-800 rounded-lg shadow-xl w-full max-w-sm">
                <form onSubmit={handleSubmit} className="p-8 space-y-6 text-white">
                    <div className="text-center">
                       <UserCircleIcon className="w-16 h-16 mx-auto text-slate-400 mb-2" />
                       <h2 className="text-xl font-bold">Login para {user}</h2>
                       <p className="text-slate-400">Digite sua senha para continuar.</p>
                    </div>
                    <div>
                        <label htmlFor="password" className="block text-sm font-medium text-slate-300 sr-only">Senha</label>
                        <input
                            id="password"
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="mt-1 block w-full p-3 border border-slate-600 rounded-md shadow-sm focus:ring-teal-500 focus:border-teal-500 text-slate-900 bg-slate-200"
                            placeholder="Senha"
                            required
                            autoFocus
                        />
                    </div>
                    {error && <p className="text-red-400 text-sm text-center">{error}</p>}
                    <div className="flex items-center justify-between gap-4 pt-2">
                        <button type="button" onClick={onClose} className={buttonStyles.secondary + " w-full"}>
                            Voltar
                        </button>
                        <button type="submit" className={buttonStyles.primary + " w-full"}>
                            Entrar
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};


const LoginScreen = ({ onLogin }: { onLogin: (type: 'clinic' | 'personal') => void }) => (
    <div className="flex items-center justify-center h-screen bg-slate-900">
        <div className="text-center p-10 bg-slate-800 rounded-lg shadow-2xl text-white">
            <h1 className="text-4xl font-bold mb-4">Sistema de Gestão Aurum Clinic</h1>
            <p className="text-slate-400 mb-8">Conecte sua conta para começar a gerenciar sua clínica.</p>
            <div className="flex flex-col md:flex-row gap-4 justify-center">
                <button
                    onClick={() => onLogin('clinic')}
                    className="bg-teal-500 hover:bg-teal-600 text-white font-bold py-3 px-6 rounded-lg transition-transform transform hover:scale-105 shadow-lg"
                >
                    Entrar como Clínica
                </button>
                <button
                    disabled
                    className="bg-slate-600 text-slate-400 font-bold py-3 px-6 rounded-lg cursor-not-allowed"
                >
                    Entrar com Conta Pessoal (Em Breve)
                </button>
            </div>
        </div>
    </div>
);

const UserSelectionScreen = ({ onSelect }: { onSelect: (user: User) => void }) => (
    <div className="flex items-center justify-center h-screen bg-slate-900 text-white">
        <div className="p-10 bg-slate-800 rounded-lg shadow-2xl">
            <h2 className="text-2xl font-bold mb-6 text-center">Quem está usando?</h2>
            <div className="flex gap-4">
                <button onClick={() => onSelect('Thales')} className="flex flex-col items-center gap-2 bg-sky-500 hover:bg-sky-600 text-white font-bold py-4 px-8 rounded-lg transition-transform transform hover:scale-105">
                    <UserCircleIcon className="w-12 h-12" />
                    Thales
                </button>
                <button onClick={() => onSelect('Dra. Amanda')} className="flex flex-col items-center gap-2 bg-pink-500 hover:bg-pink-600 text-white font-bold py-4 px-8 rounded-lg transition-transform transform hover:scale-105">
                     <UserCircleIcon className="w-12 h-12" />
                    Dra. Amanda
                </button>
            </div>
        </div>
    </div>
);

const Sidebar = ({ currentView, setCurrentView }: { currentView: View, setCurrentView: (view: View) => void }) => {
    const navItems = [
        { id: 'dashboard', label: 'Início', icon: HomeIcon },
        { id: 'agenda', label: 'Agenda', icon: CalendarDaysIcon },
        { id: 'pacientes', label: 'Pacientes', icon: UsersIcon },
        { id: 'fluxo_caixa', label: 'Fluxo de Caixa', icon: BanknotesIcon },
        { id: 'relatorios', label: 'Relatórios', icon: ChartBarIcon },
        { id: 'financeiro', label: 'Configurações', icon: CurrencyDollarIcon },
    ];
    return (
        <aside className="w-64 bg-slate-800 text-white flex flex-col">
            <div className="p-6 text-center">
                <h2 className="text-2xl font-bold text-teal-400">Aurum Clinic</h2>
            </div>
            <nav className="flex-1 px-4 py-2">
                {navItems.map(item => (
                    <button key={item.id} onClick={() => setCurrentView(item.id as View)} className={`w-full text-left flex items-center p-3 rounded-lg my-1 transition-colors ${currentView === item.id ? 'bg-teal-500' : 'hover:bg-slate-700'}`}>
                        <item.icon className="w-6 h-6 mr-3" />
                        {item.label}
                    </button>
                ))}
            </nav>
        </aside>
    );
};

const Header = ({ activeUser, onLogout, currentView }: { activeUser: FirebaseUser | null, onLogout: () => void, currentView: View }) => {
    const viewTitles: Record<View, string> = {
        dashboard: 'Dashboard',
        agenda: 'Agenda do Dia',
        pacientes: 'Cadastro de Pacientes',
        financeiro: 'Configurações',
        fluxo_caixa: 'Fluxo de Caixa',
        relatorios: 'Relatórios Gerenciais',
        atividades: 'Log de Atividades',
    };

    return (
        <header className="bg-white shadow-md p-4 flex justify-between items-center z-10">
            <h1 className="text-xl font-semibold capitalize">{viewTitles[currentView]}</h1>
            <div className="flex items-center">
                <span className="mr-4">Olá, <span className="font-bold">{activeUser?.email}</span></span>
                <button onClick={onLogout} className="bg-slate-600 hover:bg-slate-700 text-white font-bold py-2 px-4 rounded-lg">Sair</button>
            </div>
        </header>
    );
};

const DashboardView = ({ appointments, transactions, logs, setCurrentView }: { appointments: Appointment[], transactions: Transaction[], logs: ActivityLog[], setCurrentView: (view: View) => void }) => {
    const totalReceitas = transactions.filter(t => t.type === 'receita').reduce((acc, t) => acc + t.amount, 0);
    const totalDespesas = transactions.filter(t => t.type === 'despesa').reduce((acc, t) => acc + t.amount, 0);

    return (
        <div>
            <h1 className="text-3xl font-bold mb-6">Dashboard</h1>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                
                <div className="bg-white p-6 rounded-lg shadow hover:shadow-lg transition-shadow">
                    <h2 className="font-bold text-lg mb-4 flex items-center"><CalendarDaysIcon className="w-6 h-6 mr-2 text-teal-500" /> Próximos Agendamentos</h2>
                    {appointments.length > 0 ? (
                        <ul>{appointments.slice(0, 5).map(a => <li key={a.id} className="border-b py-2 flex justify-between"><span>{a.time} - {a.patientName}</span><span className={`text-xs font-semibold px-2 py-1 rounded-full ${a.paymentStatus === 'Pendente' ? 'bg-yellow-200 text-yellow-800' : 'bg-green-200 text-green-800'}`}>{a.paymentStatus}</span></li>)}</ul>
                    ) : <p className="text-slate-500">Nenhum agendamento para hoje.</p>}
                     <button onClick={() => setCurrentView('agenda')} className="text-teal-500 hover:text-teal-700 font-semibold mt-4 flex items-center">Ver agenda completa <ArrowUpRightIcon className="w-4 h-4 ml-1"/></button>
                </div>
                
                 <div className="bg-white p-6 rounded-lg shadow hover:shadow-lg transition-shadow">
                    <h2 className="font-bold text-lg mb-4 flex items-center"><BanknotesIcon className="w-6 h-6 mr-2 text-teal-500"/>Resumo Financeiro do Mês</h2>
                    <div className="space-y-2">
                      <div className="flex justify-between items-center"><p>Receitas:</p><p className="text-green-600 font-bold text-lg">{formatCurrency(totalReceitas)}</p></div>
                      <div className="flex justify-between items-center"><p>Despesas:</p><p className="text-red-600 font-bold text-lg">{formatCurrency(totalDespesas)}</p></div>
                      <div className="flex justify-between items-center border-t pt-2 mt-2"><p className="font-bold">Saldo:</p><p className="font-bold text-xl text-slate-800">{formatCurrency(totalReceitas - totalDespesas)}</p></div>
                    </div>
                    <button onClick={() => setCurrentView('fluxo_caixa')} className="text-teal-500 hover:text-teal-700 font-semibold mt-4 flex items-center">Ver fluxo de caixa <ArrowUpRightIcon className="w-4 h-4 ml-1"/></button>
                </div>

                 <div className="bg-white p-6 rounded-lg shadow hover:shadow-lg transition-shadow">
                    <h2 className="font-bold text-lg mb-4 flex items-center"><ClockIcon className="w-6 h-6 mr-2 text-teal-500" />Atividade Recente</h2>
                    {logs.length > 0 ? (
                        <ul>{logs.slice(0, 5).map(l => <li key={l.id} className="text-sm py-1 border-b"><span className="font-semibold">{l.user}</span>: {l.action}</li>)}</ul>
                    ) : <p className="text-slate-500">Nenhuma atividade registrada.</p>}
                </div>
            </div>
        </div>
    );
}

// --- PACIENTES VIEW ---
const PatientsView = ({ patients, setPatients, addActivity, isLoading }: { patients: Patient[], setPatients: React.Dispatch<React.SetStateAction<Patient[]>>, addActivity: (action: string) => void, isLoading: boolean }) => {
    const [isFormModalOpen, setIsFormModalOpen] = useState(false);
    const [isRecordModalOpen, setIsRecordModalOpen] = useState(false);
    const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
    const [searchTerm, setSearchTerm] = useState('');

    const handleAddPatient = () => {
        setSelectedPatient(null);
        setIsFormModalOpen(true);
    };

    const handleEditPatient = (patient: Patient) => {
        setSelectedPatient(patient);
        setIsFormModalOpen(true);
    };
    
    const handleViewRecord = (patient: Patient) => {
        setSelectedPatient(patient);
        setIsRecordModalOpen(true);
    };

    const handleDeletePatient = async (patientId: string) => {
        if(window.confirm("Tem certeza que deseja excluir este paciente?")) {
            try {
                await deleteDoc(doc(db, "patients", patientId));
                setPatients(prev => prev.filter(p => p.id !== patientId));
                addActivity(`Excluiu o paciente ID ${patientId}.`);
            } catch (error) {
                console.error("Erro ao excluir paciente: ", error);
                alert("Ocorreu um erro ao excluir o paciente.");
            }
        }
    };

    const handleSavePatient = async (patientData: Omit<Patient, 'id'>) => {
        try {
            if (selectedPatient?.id) { // Editando
                const patientRef = doc(db, "patients", selectedPatient.id);
                await setDoc(patientRef, patientData, { merge: true });
                const updatedPatient = { ...patientData, id: selectedPatient.id };
                setPatients(prev => prev.map(p => p.id === selectedPatient.id ? updatedPatient : p));
                addActivity(`Editou os dados de ${patientData.name}.`);
            } else { // Adicionando
                const docRef = await addDoc(collection(db, "patients"), patientData);
                const newPatient = { ...patientData, id: docRef.id };
                setPatients(prev => [...prev, newPatient].sort((a,b) => a.name.localeCompare(b.name)));
                addActivity(`Adicionou o paciente ${newPatient.name}.`);
            }
            setIsFormModalOpen(false);
            setSelectedPatient(null);
        } catch(error) {
            console.error("Erro ao salvar paciente: ", error);
            alert("Ocorreu um erro ao salvar o paciente.");
        }
    };
    
    const handleSavePatientRecord = async (updatedPatient: Patient) => {
        try {
            const patientRef = doc(db, "patients", updatedPatient.id);
            // Excluindo o 'id' do objeto a ser salvo para não duplicar no documento
            const { id, ...patientData } = updatedPatient;
            await setDoc(patientRef, patientData, { merge: true });

            setPatients(prev => prev.map(p => p.id === updatedPatient.id ? updatedPatient : p));
            addActivity(`Atualizou o prontuário de ${updatedPatient.name}.`);
            setIsRecordModalOpen(false);
        } catch(error) {
            console.error("Erro ao salvar prontuário: ", error);
            alert("Ocorreu um erro ao salvar o prontuário.");
        }
    };

    const filteredPatients = patients.filter(p => p.name.toLowerCase().includes(searchTerm.toLowerCase()));

    return (
        <div>
            <div className="flex justify-between items-center mb-6">
                <input
                    type="text"
                    placeholder="Buscar paciente..."
                    className="p-2 border rounded-md"
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                />
                <button onClick={handleAddPatient} className={buttonStyles.primary}>
                    <PlusIcon className="w-5 h-5 inline-block mr-2" />
                    Adicionar Paciente
                </button>
            </div>
            
            <div className="bg-white shadow-md rounded-lg overflow-hidden">
                 {isLoading ? (
                    <div className="text-center p-10">Carregando pacientes...</div>
                 ) : (
                    <table className="min-w-full divide-y divide-slate-200">
                        <thead className="bg-slate-50">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Nome</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Contato</th>
                                <th className="px-6 py-3 text-center text-xs font-medium text-slate-500 uppercase tracking-wider">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-slate-200">
                            {filteredPatients.map(patient => (
                                <tr key={patient.id}>
                                    <td className="px-6 py-4 whitespace-nowrap">{patient.name}</td>
                                    <td className="px-6 py-4 whitespace-nowrap">{patient.phone}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-center">
                                        <button onClick={() => handleViewRecord(patient)} className="text-blue-600 hover:text-blue-900 mr-4">Prontuário</button>
                                        <button onClick={() => handleEditPatient(patient)} className="text-teal-600 hover:text-teal-900 mr-4">Editar</button>
                                        <button onClick={() => handleDeletePatient(patient.id)} className="text-red-600 hover:text-red-900">Excluir</button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                 )}
            </div>

            {isFormModalOpen && (
                <PatientFormModal
                    patient={selectedPatient}
                    onClose={() => setIsFormModalOpen(false)}
                    onSave={handleSavePatient}
                />
            )}
             {isRecordModalOpen && selectedPatient && (
                <PatientRecordModal
                    patient={selectedPatient}
                    onClose={() => setIsRecordModalOpen(false)}
                    onSave={handleSavePatientRecord}
                />
            )}
        </div>
    );
};

const PatientFormModal = ({ patient, onClose, onSave }: { patient: Patient | null, onClose: () => void, onSave: (patient: Omit<Patient, 'id'>) => void }) => {
    const [formData, setFormData] = useState(
        patient ? { ...patient } : {
            name: '', email: '', phone: '',
            anamnesis: {
                preExistingConditions: '', currentMedications: '', previousSurgeries: '', allergies: '',
                sleepQuality: '', diet: '', waterIntake: '', physicalActivity: '', exams: ''
            },
            medicalHistoryNotes: '', customFields: [], documents: []
        }
    );

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const { id, ...patientData } = formData; // Remove o 'id' antes de salvar
        onSave(patientData);
    };
    
    return (
        <Modal onClose={onClose} title={patient ? "Editar Paciente" : "Adicionar Paciente"}>
            <form onSubmit={handleSubmit} className="space-y-4">
                 <div>
                    <label className={formLabelStyles}>Nome Completo</label>
                    <input type="text" name="name" value={formData.name} onChange={handleChange} className={inputStyles} required />
                </div>
                 <div>
                    <label className={formLabelStyles}>Telefone</label>
                    <input type="text" name="phone" value={formData.phone} onChange={handleChange} className={inputStyles} required />
                </div>
                 <div>
                    <label className={formLabelStyles}>Email</label>
                    <input type="email" name="email" value={formData.email} onChange={handleChange} className={inputStyles} />
                </div>
                <div>
                    <label className={formLabelStyles}>Anotações de Histórico</label>
                    <textarea name="medicalHistoryNotes" value={formData.medicalHistoryNotes} onChange={handleChange} className={inputStyles} rows={4}></textarea>
                </div>
                <div className="flex justify-end pt-4">
                    <button type="button" onClick={onClose} className={buttonStyles.secondary + " mr-2"}>Cancelar</button>
                    <button type="submit" className={buttonStyles.primary}>Salvar</button>
                </div>
            </form>
        </Modal>
    );
};

const PatientRecordModal = ({ patient, onClose, onSave }: { patient: Patient, onClose: () => void, onSave: (p: Patient) => void }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [formData, setFormData] = useState<Patient>(patient);
    const [summary, setSummary] = useState('');
    const [isSummarizing, setIsSummarizing] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleAnamnesisChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({
            ...prev,
            anamnesis: { ...prev.anamnesis, [name as keyof Patient['anamnesis']]: value }
        }));
    };

    const handleNotesChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        setFormData(prev => ({...prev, medicalHistoryNotes: e.target.value}));
    }
    
    const handleCustomFieldChange = (index: number, field: 'label' | 'value', value: string) => {
        const updatedFields = [...formData.customFields];
        updatedFields[index] = {...updatedFields[index], [field]: value};
        setFormData(prev => ({...prev, customFields: updatedFields}));
    };
    
    const addCustomField = () => {
        setFormData(prev => ({...prev, customFields: [...prev.customFields, {id: Date.now(), label: '', value: ''}]}));
    };

    const removeCustomField = (id: number) => {
        setFormData(prev => ({...prev, customFields: prev.customFields.filter(f => f.id !== id)}));
    }

    const handleSaveClick = () => {
        onSave(formData);
        setIsEditing(false);
    };

    const handleCancelEdit = () => {
        setFormData(patient); // Revert changes
        setIsEditing(false);
    };

    const handleAttachClick = () => {
        fileInputRef.current?.click();
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            const newDocument: PatientDocument = {
                id: Date.now(),
                name: file.name,
                date: new Date().toISOString().split('T')[0],
            };
            setFormData(prev => ({
                ...prev,
                documents: [...(prev.documents || []), newDocument],
            }));
        }
    };

    const handleGenerateSummary = async () => {
        setIsSummarizing(true);
        setSummary('');
        try {
            const patientData = `
                Ficha de Anamnese do Paciente: ${formData.name}
                - Patologias pré-existentes: ${formData.anamnesis.preExistingConditions || 'N/A'}
                - Medicamentos em uso: ${formData.anamnesis.currentMedications || 'N/A'}
                - Cirurgias prévias: ${formData.anamnesis.previousSurgeries || 'N/A'}
                - Alergias: ${formData.anamnesis.allergies || 'N/A'}
                - Qualidade do sono: ${formData.anamnesis.sleepQuality || 'N/A'}
                - Alimentação: ${formData.anamnesis.diet || 'N/A'}
                - Ingestão de água: ${formData.anamnesis.waterIntake || 'N/A'}
                - Atividade física: ${formData.anamnesis.physicalActivity || 'N/A'}
                - Exames: ${formData.anamnesis.exams || 'N/A'}
                
                Histórico e Anotações Gerais:
                ${formData.medicalHistoryNotes || 'Nenhuma anotação.'}
                
                Campos Personalizados:
                ${formData.customFields.map(f => `- ${f.label}: ${f.value}`).join('\n') || 'Nenhum.'}
            `;

            const prompt = `Você é um assistente médico. Analise a seguinte ficha de anamnese e gere um resumo conciso e informativo em um único parágrafo, destacando os pontos mais críticos para um profissional de saúde. Use uma linguagem clara e direta. Ficha: \n\n${patientData}`;
            
            const response = await ai.models.generateContent({
              model: 'gemini-2.5-flash',
              contents: prompt,
            });

            setSummary(response.text);

        } catch (error) {
            console.error("Error generating summary:", error);
            setSummary("Ocorreu um erro ao gerar o resumo. Verifique a chave de API e a conexão.");
        } finally {
            setIsSummarizing(false);
        }
    };
    
    const anamnesisFields: { name: keyof Patient['anamnesis']; label: string }[] = [
        { name: 'preExistingConditions', label: '1 - Patologias pré-existentes' },
        { name: 'currentMedications', label: '2 - Medicamentos em uso' },
        { name: 'previousSurgeries', label: '3 - Cirurgias prévias' },
        { name: 'allergies', label: '4 - Alergias' },
        { name: 'sleepQuality', label: '5 - Qualidade do sono' },
        { name: 'diet', label: '6 - Alimentação' },
        { name: 'waterIntake', label: '7 - Ingestão de água' },
        { name: 'physicalActivity', label: '8 - Atividade física' },
        { name: 'exams', label: '9 - Exames' }
    ];

    return (
        <Modal onClose={onClose} title={`Prontuário de ${patient.name}`}>
            <div className="space-y-6">
                 {(isSummarizing || summary) && (
                    <div>
                        <h3 className="text-lg font-semibold border-b pb-2 mb-3 text-slate-800 flex items-center">
                            <SparklesIcon className="w-5 h-5 mr-2 text-teal-500" />
                            Resumo com IA
                        </h3>
                        <div className="bg-teal-50 p-4 rounded-lg">
                            {isSummarizing ? (
                                <p className="text-teal-800 animate-pulse">Gerando resumo...</p>
                            ) : (
                                <p className="text-slate-800 whitespace-pre-wrap">{summary}</p>
                            )}
                        </div>
                    </div>
                 )}
                <div>
                    <h3 className="text-lg font-semibold border-b pb-2 mb-3 text-slate-800">Informações de Contato</h3>
                    <p><strong>Telefone:</strong> {patient.phone}</p>
                    <p><strong>Email:</strong> {patient.email}</p>
                </div>
                <div>
                    <h3 className="text-lg font-semibold border-b pb-2 mb-3 text-slate-800">Anamnese</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
{/* FIX: Removed the key from the component and wrapped it in a div with the key to avoid a misleading TypeScript error. */}
                        {anamnesisFields.map(field => (
                            <div key={field.name}>
                                <AnamnesisField 
                                    label={field.label}
                                    name={field.name}
                                    value={formData.anamnesis[field.name]}
                                    isEditing={isEditing}
                                    onChange={handleAnamnesisChange}
                                />
                            </div>
                        ))}
                    </div>
                </div>
                 <div>
                    <h3 className="text-lg font-semibold border-b pb-2 mb-3 text-slate-800">Histórico e Anotações Gerais</h3>
                    {isEditing ? (
                         <textarea name="medicalHistoryNotes" value={formData.medicalHistoryNotes} onChange={handleNotesChange} className={inputStyles} rows={3}></textarea>
                    ) : (
                         <p className="whitespace-pre-wrap bg-slate-50 p-3 rounded-md min-h-[40px] text-slate-800">{formData.medicalHistoryNotes || <span className="text-slate-400">Nenhuma anotação.</span>}</p>
                    )}
                </div>
                <div>
                    <h3 className="text-lg font-semibold border-b pb-2 mb-3 text-slate-800">Campos Personalizados</h3>
                     {isEditing ? (
                        <div className="space-y-3">
                            {formData.customFields.map((field, index) => (
                                <div key={field.id} className="flex items-center gap-2 p-2 bg-slate-50 rounded">
                                    <input type="text" placeholder="Rótulo" value={field.label} onChange={(e) => handleCustomFieldChange(index, 'label', e.target.value)} className={inputStyles + " mt-0 flex-1"}/>
                                    <input type="text" placeholder="Valor" value={field.value} onChange={(e) => handleCustomFieldChange(index, 'value', e.target.value)} className={inputStyles + " mt-0 flex-1"}/>
                                    <button onClick={() => removeCustomField(field.id)} className="p-2 text-red-500 hover:text-red-700"><TrashIcon className="w-5 h-5"/></button>
                                </div>
                            ))}
                            <button onClick={addCustomField} className={buttonStyles.secondary + " text-sm"}><PlusIcon className="w-4 h-4 inline mr-1"/>Adicionar Campo</button>
                        </div>
                    ) : (
                         formData.customFields.length > 0 ? (
                            <div className="space-y-1">
                                {formData.customFields.map(field => (
                                    <p key={field.id}><strong>{field.label}:</strong> {field.value}</p>
                                ))}
                            </div>
                        ) : <p className="text-slate-400">Nenhum campo personalizado.</p>
                    )}
                </div>
                <div>
                    <h3 className="text-lg font-semibold border-b pb-2 mb-2 text-slate-800">Documentos</h3>
                    {formData.documents && formData.documents.length > 0 ? (
                        <ul className="list-disc list-inside space-y-1">
                            {formData.documents.map(doc => <li key={doc.id} className="text-sm">{doc.name} - <span className="text-slate-500">{new Date(doc.date).toLocaleDateString('pt-BR', {timeZone: 'UTC'})}</span></li>)}
                        </ul>
                    ) : <p className="text-slate-400">Nenhum documento anexado.</p>}
                     <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" />
                     <button onClick={handleAttachClick} disabled={!isEditing} className={buttonStyles.secondary + " mt-3"}>
                        <DocumentPlusIcon className="w-5 h-5 inline mr-2" /> Anexar
                     </button>
                </div>
            </div>
             <footer className="flex justify-between items-center p-4 border-t mt-6 -mx-6 -mb-6 bg-slate-50 rounded-b-lg">
                <div>
                     <button onClick={handleGenerateSummary} disabled={isSummarizing} className={buttonStyles.secondary + " ml-2"}>
                        <SparklesIcon className="w-5 h-5 inline mr-2" />
                        {isSummarizing ? "Gerando..." : "Gerar Resumo com IA"}
                    </button>
                </div>
                <div>
                {!isEditing ? (
                    <>
                        <button onClick={onClose} className={buttonStyles.secondary}>Fechar</button>
                        <button onClick={() => setIsEditing(true)} className={buttonStyles.primary + " ml-2"}>
                            <PencilIcon className="w-5 h-5 inline mr-2"/>
                            Editar Prontuário
                        </button>
                    </>
                ) : (
                    <>
                        <button onClick={handleCancelEdit} className={buttonStyles.secondary}>Cancelar</button>
                        <button onClick={handleSaveClick} className={buttonStyles.primary + " ml-2"}>
                            <CheckCircleIcon className="w-5 h-5 inline mr-2" />
                            Salvar Alterações
                        </button>
                    </>
                )}
                </div>
            </footer>
        </Modal>
    );
};

// --- AGENDA VIEW ---
const NewAppointmentModal = ({ onClose, onSave, patients, professionals }: { 
    onClose: () => void, 
    onSave: (data: { time: string, patientId: string, professionalId: number }) => void, 
    patients: Patient[], 
    professionals: Professional[] 
}) => {
    const [time, setTime] = useState('');
    const [patientId, setPatientId] = useState('');
    const [professionalId, setProfessionalId] = useState('');

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!time || !patientId || !professionalId) {
            alert('Por favor, preencha todos os campos.');
            return;
        }
        onSave({ time, patientId: patientId, professionalId: parseInt(professionalId) });
    };

    return (
        <Modal onClose={onClose} title="Novo Agendamento">
            <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                    <label className={formLabelStyles}>Horário</label>
                    <input type="time" value={time} onChange={e => setTime(e.target.value)} className={inputStyles} required />
                </div>
                <div>
                    <label className={formLabelStyles}>Paciente</label>
                    <select value={patientId} onChange={e => setPatientId(e.target.value)} className={inputStyles} required>
                        <option value="">Selecione...</option>
                        {patients.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                </div>
                <div>
                    <label className={formLabelStyles}>Profissional</label>
                    <select value={professionalId} onChange={e => setProfessionalId(e.target.value)} className={inputStyles} required>
                        <option value="">Selecione...</option>
                        {professionals.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                </div>
                <div className="flex justify-end pt-4">
                    <button type="button" onClick={onClose} className={buttonStyles.secondary + " mr-2"}>Cancelar</button>
                    <button type="submit" className={buttonStyles.primary}>Agendar</button>
                </div>
            </form>
        </Modal>
    );
};

const AgendaView = ({ appointments, setAppointments, patients, professionals, services, addActivity, financialSettings, setTransactions }: { 
    appointments: Appointment[], 
    setAppointments: React.Dispatch<React.SetStateAction<Appointment[]>>,
    patients: Patient[],
    professionals: Professional[],
    services: Service[],
    addActivity: (action: string) => void,
    financialSettings: FinancialSettings,
    setTransactions: React.Dispatch<React.SetStateAction<Transaction[]>>
}) => {
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isNewAppointmentModalOpen, setIsNewAppointmentModalOpen] = useState(false);
    const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);

    const handleManage = (apt: Appointment) => {
        setSelectedAppointment(apt);
        setIsModalOpen(true);
    };
    
    const handleSave = (updatedAppointment: Appointment) => {
        setAppointments(prev => prev.map(a => a.id === updatedAppointment.id ? updatedAppointment : a));
        addActivity(`Atualizou o agendamento de ${updatedAppointment.patientName}`);
        setIsModalOpen(false);
    };
    
    const handleAddNewAppointment = (newAppointmentData: { time: string, patientId: string, professionalId: number }) => {
        const patientName = patients.find(p => p.id === newAppointmentData.patientId)?.name || 'Desconhecido';
        const newAppointment: Appointment = {
            ...newAppointmentData,
            id: Date.now(),
            patientName,
            paymentStatus: 'Pendente',
        };
        setAppointments(prev => [...prev, newAppointment].sort((a,b) => a.time.localeCompare(b.time)));
        addActivity(`Agendou para ${newAppointment.patientName} às ${newAppointment.time}.`);
        setIsNewAppointmentModalOpen(false);
    };

    return (
        <div className="bg-white p-6 rounded-lg shadow">
            <div className="flex justify-between items-center mb-4">
                <h2 className="text-2xl font-bold">Agenda do Dia</h2>
                <button onClick={() => setIsNewAppointmentModalOpen(true)} className={buttonStyles.primary}>
                    <PlusIcon className="w-5 h-5 inline mr-2" />
                    Adicionar Agendamento
                </button>
            </div>
            <div className="divide-y divide-slate-200">
                {appointments.map((apt) => (
                    <div key={apt.id} className="py-4 flex items-center justify-between">
                        <div>
                            <p className="font-bold">{apt.time} - {apt.patientName}</p>
                            <p className="text-sm text-slate-500">Profissional: {professionals.find(p => p.id === apt.professionalId)?.name || 'N/A'}</p>
                        </div>
                        <div className="flex items-center gap-4">
                           <span className={`text-sm font-semibold px-3 py-1 rounded-full ${apt.paymentStatus === 'Pendente' ? 'bg-yellow-200 text-yellow-800' : apt.paymentStatus === 'Pago' ? 'bg-green-200 text-green-800' : 'bg-red-200 text-red-800'}`}>{apt.paymentStatus}</span>
                           <button onClick={() => handleManage(apt)} className={buttonStyles.primary}>Atender</button>
                        </div>
                    </div>
                ))}
            </div>
             {isModalOpen && selectedAppointment && (
                <AppointmentModal 
                    appointment={selectedAppointment}
                    onClose={() => setIsModalOpen(false)}
                    onSave={handleSave}
                    professionals={professionals}
                    services={services}
                    financialSettings={financialSettings}
                    setTransactions={setTransactions}
                    addActivity={addActivity}
                />
             )}
             {isNewAppointmentModalOpen && (
                 <NewAppointmentModal 
                    onClose={() => setIsNewAppointmentModalOpen(false)}
                    onSave={handleAddNewAppointment}
                    patients={patients}
                    professionals={professionals}
                 />
             )}
        </div>
    );
};

const AppointmentModal = ({ appointment, onClose, onSave, professionals, services, financialSettings, setTransactions, addActivity }: {
    appointment: Appointment,
    onClose: () => void,
    onSave: (apt: Appointment) => void,
    professionals: Professional[],
    services: Service[],
    financialSettings: FinancialSettings,
    setTransactions: React.Dispatch<React.SetStateAction<Transaction[]>>,
    addActivity: (action: string) => void
}) => {
    const [status, setStatus] = useState(appointment.paymentStatus);
    const [notes, setNotes] = useState(appointment.notes || '');

    const handleMarkAsPaid = () => {
        // Here you would open a payment details modal. For now, we simplify.
        if (window.confirm("Confirmar pagamento e lançar no fluxo de caixa?")) {
            const updatedAppointment = { ...appointment, paymentStatus: 'Pago' as const, notes };
            
            // Simplified: assumes the first service and creates a transaction
            const service = services[0]; 
            const transaction: Omit<Transaction, 'id'> = {
                date: new Date().toISOString().split('T')[0],
                description: `Pagamento: ${service.name} - ${appointment.patientName}`,
                category: 'Consultas e Procedimentos',
                type: 'receita',
                amount: service.price,
                accountId: 'banco', // Default to bank
                appointmentId: appointment.id
            };

            setTransactions(prev => [{...transaction, id: Date.now()}, ...prev]);
            addActivity(`Registrou pagamento para ${appointment.patientName}.`);
            onSave(updatedAppointment);
        }
    };
    
    const handleSave = () => {
        onSave({ ...appointment, notes, paymentStatus: status });
    };

    return (
        <Modal onClose={onClose} title={`Atendimento: ${appointment.patientName} - ${appointment.time}`}>
            <div className="space-y-4">
                <div>
                    <label className={formLabelStyles}>Status</label>
                    <select value={status} onChange={e => setStatus(e.target.value as 'Pendente' | 'Pago' | 'Faltou')} className={inputStyles}>
                        <option>Pendente</option>
                        <option>Pago</option>
                        <option>Faltou</option>
                    </select>
                </div>
                 <div>
                    <label className={formLabelStyles}>Anotações do Atendimento</label>
                    <textarea value={notes} onChange={e => setNotes(e.target.value)} className={inputStyles} rows={5}></textarea>
                </div>

                <div className="flex justify-between items-center pt-4 border-t">
                    <div>
                        <button type="button" onClick={onClose} className={buttonStyles.secondary}>Cancelar</button>
                        <button type="button" onClick={handleSave} className={buttonStyles.primary + " ml-2"}>Salvar Anotações</button>
                    </div>
                    {status !== 'Pago' && (
                         <button type="button" onClick={handleMarkAsPaid} className={buttonStyles.primary}>
                            <CheckCircleIcon className="w-5 h-5 inline mr-2" />
                            Registrar Pagamento
                        </button>
                    )}
                </div>
            </div>
        </Modal>
    );
};

// --- FLUXO DE CAIXA VIEW ---
const CashFlowView = ({ transactions, setTransactions, categories, addActivity }: { transactions: Transaction[], setTransactions: React.Dispatch<React.SetStateAction<Transaction[]>>, categories: Categories, addActivity: (action: string) => void }) => {
    const [isModalOpen, setIsModalOpen] = useState(false);
    
    const handleAddTransaction = (transaction: Omit<Transaction, 'id'>) => {
        const newTransaction = { ...transaction, id: Date.now() };
        setTransactions(prev => [newTransaction, ...prev].sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
        addActivity(`Adicionou transação: ${transaction.description}`);
        setIsModalOpen(false);
    };

    return (
        <div>
            <div className="flex justify-end mb-6">
                <button onClick={() => setIsModalOpen(true)} className={buttonStyles.primary}>
                     <PlusIcon className="w-5 h-5 inline-block mr-2" />
                     Adicionar Transação
                </button>
            </div>
            <div className="bg-white shadow-md rounded-lg overflow-hidden">
                <table className="min-w-full divide-y divide-slate-200">
                     <thead className="bg-slate-50">
                        <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Data</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Descrição</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Categoria</th>
                            <th className="px-6 py-3 text-right text-xs font-medium text-slate-500 uppercase tracking-wider">Valor</th>
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-slate-200">
                        {transactions.map(t => (
                            <tr key={t.id}>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600">{new Date(t.date).toLocaleDateString('pt-BR', {timeZone: 'UTC'})}</td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-900">{t.description}</td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600">{t.category}</td>
                                <td className={`px-6 py-4 whitespace-nowrap text-sm text-right font-semibold ${t.type === 'receita' ? 'text-green-600' : 'text-red-600'}`}>
                                    {t.type === 'receita' ? '+' : '-'} {formatCurrency(t.amount)}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {isModalOpen && <TransactionModal onClose={() => setIsModalOpen(false)} onSave={handleAddTransaction} categories={categories} />}
        </div>
    );
};

const TransactionModal = ({ onClose, onSave, categories }: { onClose: () => void, onSave: (transaction: Omit<Transaction, 'id'>) => void, categories: Categories }) => {
    const [type, setType] = useState<'receita' | 'despesa'>('despesa');
    const [description, setDescription] = useState('');
    const [amount, setAmount] = useState(0);
    const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
    const [category, setCategory] = useState('');
    const [accountId, setAccountId] = useState<AccountId>('banco');
    
    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave({ type, description, amount, date, category, accountId });
    };

    return (
        <Modal onClose={onClose} title="Nova Transação">
            <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                    <label className={formLabelStyles}>Tipo</label>
                    <select value={type} onChange={e => setType(e.target.value as 'receita' | 'despesa')} className={inputStyles}>
                        <option value="despesa">Despesa</option>
                        <option value="receita">Receita</option>
                    </select>
                </div>
                 <div>
                    <label className={formLabelStyles}>Descrição</label>
                    <input type="text" value={description} onChange={e => setDescription(e.target.value)} className={inputStyles} required />
                </div>
                 <div>
                    <label className={formLabelStyles}>Valor (PYG)</label>
                    <input type="number" value={amount} onChange={e => setAmount(parseFloat(e.target.value) || 0)} className={inputStyles} required />
                </div>
                <div>
                    <label className={formLabelStyles}>Categoria</label>
                    <select value={category} onChange={e => setCategory(e.target.value)} className={inputStyles} required>
                        <option value="">Selecione...</option>
                        {categories[type].map(cat => <option key={cat.id} value={cat.name}>{cat.name}</option>)}
                    </select>
                </div>
                 <div>
                    <label className={formLabelStyles}>Data</label>
                    <input type="date" value={date} onChange={e => setDate(e.target.value)} className={inputStyles} required />
                </div>
                 <div>
                    <label className={formLabelStyles}>Conta</label>
                    <select value={accountId} onChange={e => setAccountId(e.target.value as AccountId)} className={inputStyles}>
                        <option value="banco">Banco</option>
                        <option value="caixa_fisico">Caixa Físico</option>
                    </select>
                </div>
                <div className="flex justify-end pt-4">
                    <button type="button" onClick={onClose} className={buttonStyles.secondary + " mr-2"}>Cancelar</button>
                    <button type="submit" className={buttonStyles.primary}>Salvar</button>
                </div>
            </form>
        </Modal>
    );
};


// --- CONFIGURAÇÕES FINANCEIRAS VIEW ---
const ServiceFormModal = ({ service, onSave, onClose }: { service: Service | null, onSave: (s: Service) => void, onClose: () => void }) => {
    const [formData, setFormData] = useState(service || { name: '', price: 0, defaultSupplyCost: 0, defaultProductCost: 0 });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value, type } = e.target;
        if (name === 'price' || name === 'defaultSupplyCost' || name === 'defaultProductCost') {
            setFormData(prev => ({ ...prev, [name]: parseFloat(value) || 0 }));
        } else {
            setFormData(prev => ({ ...prev, [name]: value }));
        }
    }

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave(formData as Service);
    }
    
    return (
        <Modal onClose={onClose} title={service ? "Editar Serviço" : "Novo Serviço"}>
            <form onSubmit={handleSubmit} className="space-y-4">
                <div><label className={formLabelStyles}>Nome</label><input name="name" value={formData.name} onChange={handleChange} className={inputStyles} required /></div>
                <div><label className={formLabelStyles}>Preço (PYG)</label><input name="price" type="number" value={formData.price} onChange={handleChange} className={inputStyles} required /></div>
                <div><label className={formLabelStyles}>Custo de Insumos (PYG)</label><input name="defaultSupplyCost" type="number" value={formData.defaultSupplyCost} onChange={handleChange} className={inputStyles} /></div>
                <div><label className={formLabelStyles}>Custo de Produtos (PYG)</label><input name="defaultProductCost" type="number" value={formData.defaultProductCost} onChange={handleChange} className={inputStyles} /></div>
                <div className="flex justify-end pt-4"><button type="button" onClick={onClose} className={buttonStyles.secondary + " mr-2"}>Cancelar</button><button type="submit" className={buttonStyles.primary}>Salvar</button></div>
            </form>
        </Modal>
    );
};

const ProfessionalFormModal = ({ professional, onSave, onClose }: { professional: Professional | null, onSave: (p: Professional) => void, onClose: () => void }) => {
    const [formData, setFormData] = useState(professional || { name: '', commissionModel: 'percentage', commissionValue: 0 });
    
    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value, type } = e.target;
        setFormData(prev => ({ ...prev, [name]: name === 'commissionValue' ? parseFloat(value) || 0 : value }));
    }

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave(formData as Professional);
    }
    
    return (
        <Modal onClose={onClose} title={professional ? "Editar Profissional" : "Novo Profissional"}>
            <form onSubmit={handleSubmit} className="space-y-4">
                <div><label className={formLabelStyles}>Nome</label><input name="name" value={formData.name} onChange={handleChange} className={inputStyles} required /></div>
                <div><label className={formLabelStyles}>Modelo de Comissão</label>
                    <select name="commissionModel" value={formData.commissionModel} onChange={handleChange} className={inputStyles}>
                        <option value="percentage">Porcentagem (%)</option>
                        <option value="fixed_commission">Valor Fixo (PYG)</option>
                    </select>
                </div>
                <div><label className={formLabelStyles}>Valor da Comissão</label><input name="commissionValue" type="number" value={formData.commissionValue} onChange={handleChange} className={inputStyles} required /></div>
                <div className="flex justify-end pt-4"><button type="button" onClick={onClose} className={buttonStyles.secondary + " mr-2"}>Cancelar</button><button type="submit" className={buttonStyles.primary}>Salvar</button></div>
            </form>
        </Modal>
    );
};

const FinancialConfigView = ({ professionals, setProfessionals, services, setServices, addActivity }: {
    professionals: Professional[],
    setProfessionals: React.Dispatch<React.SetStateAction<Professional[]>>,
    services: Service[],
    setServices: React.Dispatch<React.SetStateAction<Service[]>>,
    settings: FinancialSettings,
    setSettings: React.Dispatch<React.SetStateAction<FinancialSettings>>,
    categories: Categories,
    setCategories: React.Dispatch<React.SetStateAction<Categories>>,
    addActivity: (action: string) => void
}) => {
    const [currentTab, setCurrentTab] = useState('professionals');
    const [isProfModalOpen, setIsProfModalOpen] = useState(false);
    const [selectedProf, setSelectedProf] = useState<Professional | null>(null);
    const [isSvcModalOpen, setIsSvcModalOpen] = useState(false);
    const [selectedSvc, setSelectedSvc] = useState<Service | null>(null);
    
    const handleSaveProfessional = (prof: Professional) => {
        if(prof.id) {
            setProfessionals(prev => prev.map(p => p.id === prof.id ? prof : p));
            addActivity(`Editou o profissional ${prof.name}.`);
        } else {
            const newProf = {...prof, id: Date.now()};
            setProfessionals(prev => [...prev, newProf]);
            addActivity(`Adicionou o profissional ${newProf.name}.`);
        }
        setIsProfModalOpen(false);
    }

    const handleSaveService = (svc: Partial<Service>) => {
        if(svc.id) {
            setServices(prev => prev.map(s => s.id === svc.id ? (svc as Service) : s));
            addActivity(`Editou o serviço ${svc.name}.`);
        } else {
            const newSvc = {...svc, id: Date.now()};
            setServices(prev => [...prev, newSvc as Service]);
            addActivity(`Adicionou o serviço ${newSvc.name}.`);
        }
        setIsSvcModalOpen(false);
    }

    const handleDeleteProfessional = (id: number) => {
        if (window.confirm('Tem certeza?')) {
            setProfessionals(p => p.filter(prof => prof.id !== id));
            addActivity(`Removeu o profissional ID ${id}.`);
        }
    }
    
    const handleDeleteService = (id: number) => {
        if (window.confirm('Tem certeza?')) {
            setServices(s => s.filter(svc => svc.id !== id));
            addActivity(`Removeu o serviço ID ${id}.`);
        }
    }

    return (
        <div className="bg-white p-6 rounded-lg shadow">
            {isProfModalOpen && <ProfessionalFormModal professional={selectedProf} onClose={() => setIsProfModalOpen(false)} onSave={handleSaveProfessional} />}
            {isSvcModalOpen && <ServiceFormModal service={selectedSvc} onClose={() => setIsSvcModalOpen(false)} onSave={handleSaveService as (s: Service) => void} />}
            <div className="border-b border-slate-200 mb-4">
                <nav className="-mb-px flex space-x-8" aria-label="Tabs">
                    <button onClick={() => setCurrentTab('professionals')} className={`${currentTab === 'professionals' ? 'border-teal-500 text-teal-600' : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'} whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm`}>
                        Profissionais
                    </button>
                    <button onClick={() => setCurrentTab('services')} className={`${currentTab === 'services' ? 'border-teal-500 text-teal-600' : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'} whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm`}>
                        Serviços
                    </button>
                </nav>
            </div>
            {currentTab === 'professionals' && (
                <div>
                    <div className="flex justify-end mb-4"><button onClick={() => {setSelectedProf(null); setIsProfModalOpen(true)}} className={buttonStyles.primary}><PlusIcon className="w-5 h-5 inline mr-2" />Novo Profissional</button></div>
                    <table className="min-w-full divide-y divide-slate-200">
                        <thead className="bg-slate-50"><tr><th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase">Nome</th><th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase">Comissão</th><th className="px-6 py-3 text-center text-xs font-medium text-slate-500 uppercase">Ações</th></tr></thead>
                        <tbody className="bg-white divide-y divide-slate-200">
                            {professionals.map(p => <tr key={p.id}>
                                <td className="px-6 py-4">{p.name}</td>
{/* FIX: Removed redundant 'as number' cast. The type is already number. */}
                                <td className="px-6 py-4">{p.commissionModel === 'percentage' ? `${p.commissionValue}%` : formatCurrency(p.commissionValue)}</td>
                                <td className="px-6 py-4 text-center">
                                    <button onClick={() => {setSelectedProf(p); setIsProfModalOpen(true)}} className="text-teal-600 hover:text-teal-900 mr-4">Editar</button>
                                    <button onClick={() => handleDeleteProfessional(p.id)} className="text-red-600 hover:text-red-900">Excluir</button>
                                </td>
                            </tr>)}
                        </tbody>
                    </table>
                </div>
            )}
            {currentTab === 'services' && (
                 <div>
                    <div className="flex justify-end mb-4"><button onClick={() => {setSelectedSvc(null); setIsSvcModalOpen(true)}} className={buttonStyles.primary}><PlusIcon className="w-5 h-5 inline mr-2" />Novo Serviço</button></div>
                    <table className="min-w-full divide-y divide-slate-200">
                        <thead className="bg-slate-50"><tr><th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase">Nome</th><th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase">Preço</th><th className="px-6 py-3 text-center text-xs font-medium text-slate-500 uppercase">Ações</th></tr></thead>
                        <tbody className="bg-white divide-y divide-slate-200">
                            {services.map(s => <tr key={s.id}>
                                <td className="px-6 py-4">{s.name}</td>
                                <td className="px-6 py-4">{formatCurrency(s.price)}</td>
                                <td className="px-6 py-4 text-center">
                                    <button onClick={() => {setSelectedSvc(s); setIsSvcModalOpen(true)}} className="text-teal-600 hover:text-teal-900 mr-4">Editar</button>
                                    <button onClick={() => handleDeleteService(s.id)} className="text-red-600 hover:text-red-900">Excluir</button>
                                </td>
                            </tr>)}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}

// --- RELATÓRIOS VIEW ---
const ReportsView = ({ transactions, appointments, professionals, patients, services }: {
    transactions: Transaction[],
    appointments: Appointment[],
    professionals: Professional[],
    patients: Patient[],
    services: Service[],
}) => {
    const totalReceitas = useMemo(() => transactions.filter(t => t.type === 'receita').reduce((sum, t) => sum + t.amount, 0), [transactions]);
    const totalDespesas = useMemo(() => transactions.filter(t => t.type === 'despesa').reduce((sum, t) => sum + t.amount, 0), [transactions]);
    const netProfit = totalReceitas - totalDespesas;
    
    const revenueByCategory = useMemo(() => {
        const revenue = transactions.filter(t => t.type === 'receita');
        return revenue.reduce((acc, t) => {
            acc[t.category] = (acc[t.category] || 0) + t.amount;
            return acc;
        }, {} as Record<string, number>);
    }, [transactions]);

    return (
        <div className="space-y-6">
            <h1 className="text-3xl font-bold">Relatórios Gerenciais</h1>
            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-white p-6 rounded-lg shadow"><h3 className="text-slate-500">Receita Total</h3><p className="text-3xl font-bold text-green-600">{formatCurrency(totalReceitas)}</p></div>
                <div className="bg-white p-6 rounded-lg shadow"><h3 className="text-slate-500">Despesa Total</h3><p className="text-3xl font-bold text-red-600">{formatCurrency(totalDespesas)}</p></div>
                <div className="bg-white p-6 rounded-lg shadow"><h3 className="text-slate-500">Lucro Líquido</h3><p className="text-3xl font-bold">{formatCurrency(netProfit)}</p></div>
            </div>
            
            {/* Revenue breakdown */}
            <div className="bg-white p-6 rounded-lg shadow">
                <h2 className="font-bold text-xl mb-4">Receita por Categoria</h2>
                <div className="space-y-2">
                    {Object.entries(revenueByCategory).map(([category, amount]) => (
                        <div key={category} className="flex justify-between items-center">
                            <span>{category}</span>
                            <span className="font-semibold">{formatCurrency(amount)}</span>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

const ActivityLogView = ({logs}: {logs: ActivityLog[]}) => (
    <div className="bg-white p-6 rounded-lg shadow">
        <h2 className="text-2xl font-bold mb-4">Log de Atividades</h2>
         <ul className="divide-y divide-slate-200">
            {logs.map(log => (
                <li key={log.id} className="py-2">
                    <span className="font-semibold text-teal-600">{log.user}</span>: {log.action} 
                    <span className="text-xs text-slate-400 ml-2">({new Date(log.timestamp).toLocaleString()})</span>
                </li>
            ))}
        </ul>
    </div>
);

export default App;