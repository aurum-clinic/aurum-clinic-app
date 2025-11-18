
import React, { useState, useEffect, useMemo, useCallback } from 'react';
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

// --- TYPE DEFINITIONS ---
type View = 'dashboard' | 'agenda' | 'pacientes' | 'financeiro' | 'fluxo_caixa' | 'relatorios' | 'atividades';
type AccountId = 'caixa_fisico' | 'banco';
type User = 'Thales' | 'Dra. Amanda';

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

interface Patient {
  id: number;
  name: string;
  email: string;
  phone: string;
  allergies: string[];
  chronicConditions: string[];
  currentMedications: string[];
  medicalHistoryNotes: string;
  customFields: { id: number; label: string; value: string; }[];
  documents?: { id: number; name: string; date: string; }[];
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
  patientId: number;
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
    user: User;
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
const initialAppointments: Appointment[] = [
    { id: 1, time: '09:00', patientId: 1, patientName: 'João da Silva', paymentStatus: 'Pendente', professionalId: 1, roomId: 1 },
    { id: 2, time: '10:00', patientId: 2, patientName: 'Maria Oliveira', paymentStatus: 'Pendente', professionalId: 2, roomId: 2 },
    { id: 3, time: '11:00', patientId: 3, patientName: 'Carlos Pereira', paymentStatus: 'Pendente', professionalId: 1, roomId: 3 },
];

const initialPatients: Patient[] = [
    { id: 1, name: 'João da Silva', email: 'joao.silva@email.com', phone: '+595981123456', allergies: ['Penicilina'], chronicConditions: ['Hipertensão'], currentMedications: ['Losartana 50mg'], medicalHistoryNotes: 'Cirurgia de apêndice em 2015.', customFields: [], documents: [] },
    { id: 2, name: 'Maria Oliveira', email: 'maria.oliveira@email.com', phone: '+595981654321', allergies: [], chronicConditions: ['Diabetes Tipo 2'], currentMedications: ['Metformina 850mg'], medicalHistoryNotes: '', customFields: [{ id: 1, label: 'Tipo Sanguíneo', value: 'O+' }], documents: [{ id: 1, name: 'Consentimento - Laser', date: '2023-10-26' }] },
    { id: 3, name: 'Carlos Pereira', email: 'carlos.pereira@email.com', phone: '+595981789012', allergies: ['Iodo'], chronicConditions: [], currentMedications: [], medicalHistoryNotes: 'Pai com histórico de doença cardíaca.', customFields: [], documents: [] },
];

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

// --- CUSTOM HOOK for LocalStorage Persistence ---
function usePersistentState<T>(key: string, initialState: T): [T, React.Dispatch<React.SetStateAction<T>>] {
    const [state, setState] = useState<T>(() => {
        try {
            const storedValue = localStorage.getItem(key);
            return storedValue ? JSON.parse(storedValue) : initialState;
        } catch (error) {
            console.error(`Error reading localStorage key “${key}”:`, error);
            return initialState;
        }
    });

    useEffect(() => {
        try {
            localStorage.setItem(key, JSON.stringify(state));
        } catch (error) {
            console.error(`Error setting localStorage key “${key}”:`, error);
        }
    }, [key, state]);

    return [state, setState];
}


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
  primary: "bg-teal-500 hover:bg-teal-600 text-white font-bold py-2 px-4 rounded-lg transition-colors",
  secondary: "bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold py-2 px-4 rounded-lg transition-colors",
  danger: "bg-red-500 hover:bg-red-600 text-white font-bold py-2 px-4 rounded-lg transition-colors",
};

// --- GENERIC COMPONENTS ---
// Fix: Made children prop optional to resolve strange TS errors.
const Modal = ({ children, onClose, title }: { children?: React.ReactNode, onClose: () => void, title: string }) => (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-center">
        <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col">
            <header className="flex justify-between items-center p-4 border-b">
                <h2 className="text-xl font-bold">{title}</h2>
                <button onClick={onClose} className="p-1 rounded-full hover:bg-slate-200">
                    <XMarkIcon className="w-6 h-6" />
                </button>
            </header>
            <main className="p-6 overflow-y-auto">
                {children}
            </main>
        </div>
    </div>
);

// --- MAIN APP COMPONENT ---
function App() {
    const [isAuthenticated, setIsAuthenticated] = usePersistentState('aurum_auth', false);
    const [isUserSelection, setIsUserSelection] = useState(false);
    const [activeUser, setActiveUser] = usePersistentState<User | null>('aurum_user', null);
    const [currentView, setCurrentView] = useState<View>('dashboard');
    
    const [appointments, setAppointments] = usePersistentState<Appointment[]>('aurum_appointments', initialAppointments);
    const [patients, setPatients] = usePersistentState<Patient[]>('aurum_patients', initialPatients);
    const [professionals, setProfessionals] = usePersistentState<Professional[]>('aurum_professionals', initialProfessionals);
    const [services, setServices] = usePersistentState<Service[]>('aurum_services', initialServices);
    const [transactions, setTransactions] = usePersistentState<Transaction[]>('aurum_transactions', initialTransactions);
    const [categories, setCategories] = usePersistentState<Categories>('aurum_categories', initialCategories);
    const [activityLog, setActivityLog] = usePersistentState<ActivityLog[]>('aurum_activitylog', []);
    const [financialSettings, setFinancialSettings] = usePersistentState<FinancialSettings>('aurum_financialsettings', initialFinancialSettings);

    const addActivity = useCallback((action: string) => {
        if (!activeUser) return;
        const newActivity: ActivityLog = {
            id: Date.now(),
            timestamp: new new Date(),
            user: activeUser,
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
        setActiveUser(user);
        setIsUserSelection(false);
        setIsAuthenticated(true);
        addActivity(`Fez login no sistema.`);
    };

    const handleLogout = () => {
        addActivity(`Fez logout do sistema.`);
        setActiveUser(null);
        setIsAuthenticated(false);
    };

    if (!isAuthenticated) {
        if(isUserSelection) {
            return <UserSelectionScreen onSelect={handleUserSelect} />;
        }
        return <LoginScreen onLogin={handleLogin} />;
    }
    
    // Fix: Made children prop optional to resolve strange TS errors.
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
            case 'pacientes': return <PatientsView patients={patients} setPatients={setPatients} addActivity={addActivity} />;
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

const Header = ({ activeUser, onLogout, currentView }: { activeUser: User | null, onLogout: () => void, currentView: View }) => {
    const viewTitles: Record<View, string> = {
        dashboard: 'Dashboard',
        agenda: 'Agenda do Dia',
        pacientes: 'Cadastro de Pacientes',
        financeiro: 'Configurações Financeiras',
        fluxo_caixa: 'Fluxo de Caixa',
        relatorios: 'Relatórios Gerenciais',
        atividades: 'Log de Atividades',
    };

    return (
        <header className="bg-white shadow-md p-4 flex justify-between items-center z-10">
            <h1 className="text-xl font-semibold capitalize">{viewTitles[currentView]}</h1>
            <div className="flex items-center">
                <span className="mr-4">Olá, <span className="font-bold">{activeUser}</span></span>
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
const PatientsView = ({ patients, setPatients, addActivity }: { patients: Patient[], setPatients: React.Dispatch<React.SetStateAction<Patient[]>>, addActivity: (action: string) => void }) => {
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

    const handleDeletePatient = (patientId: number) => {
        if(window.confirm("Tem certeza que deseja excluir este paciente?")) {
            setPatients(prev => prev.filter(p => p.id !== patientId));
            addActivity(`Excluiu o paciente ID ${patientId}.`);
        }
    };

    const handleSavePatient = (patient: Patient) => {
        if (patient.id) {
            setPatients(prev => prev.map(p => p.id === patient.id ? patient : p));
            addActivity(`Editou o paciente ${patient.name}.`);
        } else {
            const newPatient = { ...patient, id: Date.now() };
            setPatients(prev => [...prev, newPatient]);
            addActivity(`Adicionou o paciente ${newPatient.name}.`);
        }
        setIsFormModalOpen(false);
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
                />
            )}
        </div>
    );
};

const PatientFormModal = ({ patient, onClose, onSave }: { patient: Patient | null, onClose: () => void, onSave: (patient: Patient) => void }) => {
    const [formData, setFormData] = useState<Omit<Patient, 'id'> & { id?: number }>(
        patient || {
            name: '', email: '', phone: '', allergies: [], chronicConditions: [],
            currentMedications: [], medicalHistoryNotes: '', customFields: [], documents: []
        }
    );

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave(formData as Patient);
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

const PatientRecordModal = ({ patient, onClose }: { patient: Patient, onClose: () => void }) => {
    return (
        <Modal onClose={onClose} title={`Prontuário de ${patient.name}`}>
            <div className="space-y-6">
                {/* Informações Básicas */}
                <div>
                    <h3 className="text-lg font-semibold border-b pb-2 mb-2">Informações de Contato</h3>
                    <p><strong>Telefone:</strong> {patient.phone}</p>
                    <p><strong>Email:</strong> {patient.email}</p>
                </div>
                {/* Anamnese */}
                <div>
                    <h3 className="text-lg font-semibold border-b pb-2 mb-2">Anamnese</h3>
                    <p><strong>Alergias:</strong> {patient.allergies.join(', ') || 'Nenhuma informada'}</p>
                    <p><strong>Condições Crônicas:</strong> {patient.chronicConditions.join(', ') || 'Nenhuma informada'}</p>
                    <p><strong>Medicamentos Atuais:</strong> {patient.currentMedications.join(', ') || 'Nenhum informado'}</p>
                </div>
                 {/* Histórico */}
                 <div>
                    <h3 className="text-lg font-semibold border-b pb-2 mb-2">Histórico e Anotações</h3>
                    <p className="whitespace-pre-wrap bg-slate-50 p-3 rounded-md">{patient.medicalHistoryNotes || 'Nenhuma anotação.'}</p>
                </div>
                {/* Documentos */}
                <div>
                    <h3 className="text-lg font-semibold border-b pb-2 mb-2">Documentos</h3>
                    {patient.documents && patient.documents.length > 0 ? (
                        <ul className="list-disc list-inside">
                            {patient.documents.map(doc => <li key={doc.id}>{doc.name} - {doc.date}</li>)}
                        </ul>
                    ) : <p>Nenhum documento anexado.</p>}
                     <button className={buttonStyles.secondary + " mt-2"}>
                        <DocumentPlusIcon className="w-5 h-5 inline mr-2" /> Anexar
                     </button>
                </div>
            </div>
        </Modal>
    );
};


// --- AGENDA VIEW ---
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

    return (
        <div className="bg-white p-6 rounded-lg shadow">
            <h2 className="text-2xl font-bold mb-4">Agenda do Dia</h2>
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
                    {/* Fix: Replaced `any` with a specific type for better type safety. */}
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
                            <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Valor</th>
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-slate-200">
                        {transactions.map(t => (
                            <tr key={t.id}>
                                <td className="px-6 py-4 whitespace-nowrap">{new Date(t.date).toLocaleDateString('pt-BR', {timeZone: 'UTC'})}</td>
                                <td className="px-6 py-4 whitespace-nowrap">{t.description}</td>
                                <td className="px-6 py-4 whitespace-nowrap">{t.category}</td>
                                <td className={`px-6 py-4 whitespace-nowrap font-semibold ${t.type === 'receita' ? 'text-green-600' : 'text-red-600'}`}>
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
                    <input type="number" value={amount} onChange={e => setAmount(Number(e.target.value))} className={inputStyles} required />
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
const FinancialConfigView = ({ professionals, setProfessionals, services, setServices, settings, setSettings, categories, setCategories, addActivity }: {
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
    
    // Simplified handlers for demonstration
    const handleSaveSettings = (newSettings: FinancialSettings) => {
        setSettings(newSettings);
        addActivity('Atualizou as configurações financeiras.');
        alert('Configurações salvas!');
    }

    return (
        <div className="bg-white p-6 rounded-lg shadow">
            <div className="border-b border-slate-200 mb-4">
                <nav className="-mb-px flex space-x-8" aria-label="Tabs">
                    <button onClick={() => setCurrentTab('professionals')} className={`${currentTab === 'professionals' ? 'border-teal-500 text-teal-600' : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'} whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm`}>
                        Profissionais
                    </button>
                    <button onClick={() => setCurrentTab('services')} className={`${currentTab === 'services' ? 'border-teal-500 text-teal-600' : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'} whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm`}>
                        Serviços
                    </button>
                    {/* Other tabs can be added here */}
                </nav>
            </div>
            {currentTab === 'professionals' && <div>List of Professionals Here...</div>}
            {currentTab === 'services' && <div>List of Services Here...</div>}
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
