import React, { useState } from 'react';
import { X, Copy, Check } from 'lucide-react';

const FILE_CONTENTS = {
  'types.ts': `export interface Expenses {
  maintenance: number; // صيانة
  trafficFines: number; // مصالحة مرورية
  tips: number; // اكرامية
  fuel: number; // سولار
  scale: number; // ميزان
  roadTolls: number; // كارتة طريق
}

export interface Transaction {
  id: string;
  date: string;
  driverName: string;
  vehicleNumber: string;
  supervisor: string; // المشرف
  branchesCount: number; // عدد فروع الرحلة
  route: string; // خط السير / فروع الرحلة
  custodyAmount: number; // العهدة (المبلغ المستلم)
  cashRepayment: number; // نقدي (توريد)
  settlementDate?: string; // تاريخ التسوية
  expenses: Expenses;
  totalExpenses: number; // اجمالي المصاريف
  netBalance: number; // صافي الحساب (الفرق)
  cumulativeBalance?: number; // اجمالي الرصيد التراكمي (الحالي + ما سبق)
  status: 'CREDIT' | 'DEBIT' | 'BALANCED'; // له | عليه | خالص
  notes?: string;
}

export enum BalanceStatus {
  CREDIT = 'CREDIT', // Driver is owed money (Yellow)
  DEBIT = 'DEBIT',   // Driver owes money (Red)
  BALANCED = 'BALANCED' // Equal (Green)
}

// Order matches the visual requirement: Tolls -> Scale -> Fuel -> Tips -> Fines -> Maintenance
export const EXCEL_HEADERS = [
  "اليوم",
  "التاريخ",
  "اسم السائق",
  "رقم السيارة",
  "المشرف",
  "عدد الفروع",
  "خط السير",
  "العهدة",
  "كارتة طريق",
  "ميزان",
  "سولار",
  "اكرامية",
  "مصالحة مرورية",
  "صيانة",
  "اجمالي المصاريف",
  "نقدي (توريد)",
  "تاريخ التسوية",
  "صافي الحساب",
  "إجمالي الرصيد (تراكمي)",
  "ملاحظات"
];`,
  'utils.ts': `import { Transaction, BalanceStatus, Expenses } from './types';

export const calculateTransaction = (
  base: Omit<Transaction, 'id' | 'totalExpenses' | 'netBalance' | 'status' | 'cumulativeBalance'> & { id?: string }
): Transaction => {
  const { custodyAmount, expenses, cashRepayment } = base;
  
  const totalExpenses = 
    (Number(expenses.maintenance) || 0) +
    (Number(expenses.trafficFines) || 0) +
    (Number(expenses.tips) || 0) +
    (Number(expenses.fuel) || 0) +
    (Number(expenses.scale) || 0) +
    (Number(expenses.roadTolls) || 0);

  // Net Balance Logic:
  // (Expenses + Cash Returned by Driver) - Custody Given
  const netBalance = (totalExpenses + (Number(cashRepayment) || 0)) - custodyAmount; 

  let status: BalanceStatus = BalanceStatus.BALANCED;
  if (netBalance > 0) status = BalanceStatus.CREDIT; // Yellow (Leh)
  if (netBalance < 0) status = BalanceStatus.DEBIT;  // Red (Alayh)

  return {
    ...base,
    id: base.id || Date.now().toString(36) + Math.random().toString(36).substr(2),
    totalExpenses,
    netBalance,
    status
  };
};

// Calculates the running total for each driver based on date
export const calculateCumulativeBalances = (transactions: Transaction[]): Transaction[] => {
  // 1. Sort Oldest -> Newest (Ascending)
  // We use a stable sort: if dates are equal, we rely on the original array order (insertion order)
  const sorted = [...transactions].sort((a, b) => {
    const d1 = new Date(a.date).getTime();
    const d2 = new Date(b.date).getTime();
    return d1 - d2;
  });

  const driverBalances: Record<string, number> = {};

  const processed = sorted.map(t => {
    // Normalize driver name to avoid case/space issues
    const driverKey = t.driverName.trim();
    
    // Get previous balance (default 0)
    const currentRunning = (driverBalances[driverKey] || 0) + t.netBalance;
    
    // Update map
    driverBalances[driverKey] = currentRunning;

    return {
      ...t,
      cumulativeBalance: currentRunning
    };
  });

  return processed;
};

// Helper to convert Western Arabic numerals (0-9) to Eastern Arabic numerals (٠-٩)
export const toArabicNumerals = (num: number | string | undefined | null): string => {
  if (num === undefined || num === null || num === '') return '';
  const str = num.toString();
  return str.replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[parseInt(d)]);
};

export const formatCurrency = (amount: number) => {
  // Format as number first, then convert digits
  const val = new Intl.NumberFormat('en-US', {
    style: 'decimal',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.abs(amount));
  
  return toArabicNumerals(val);
};

export const formatDate = (dateStr: string | Date) => {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  const year = toArabicNumerals(d.getFullYear());
  const month = toArabicNumerals(d.getMonth() + 1);
  const day = toArabicNumerals(d.getDate());
  return \`\${year}/\${month}/\${day}\`;
};

export const getArabicDayName = (dateStr: string | Date): string => {
  if (!dateStr) return '';
  const days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const d = new Date(dateStr);
  return days[d.getDay()];
};`,
  'components/TransactionForm.tsx': `import React, { useState, useEffect } from 'react';
import { PlusCircle, X, Save, Edit } from 'lucide-react';
import { Transaction, Expenses } from '../types';
import { calculateTransaction } from '../utils';

interface TransactionFormProps {
  initialData?: Transaction | null;
  onSave: (transaction: Transaction) => void;
  onClose: () => void;
}

const InputGroup = ({ label, value, onChange, type = "number", placeholder = "0" }: any) => (
  <div className="flex flex-col gap-2">
    <label className="text-base font-bold text-slate-700">{label}</label>
    <input
      type={type}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className="w-full bg-white text-slate-900 border border-slate-300 rounded-lg px-4 py-3 text-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all placeholder:text-slate-400"
    />
  </div>
);

const TransactionForm: React.FC<TransactionFormProps> = ({ initialData, onSave, onClose }) => {
  const [formData, setFormData] = useState({
    id: '',
    date: new Date().toISOString().split('T')[0],
    driverName: '',
    vehicleNumber: '',
    supervisor: '',
    branchesCount: '',
    route: '',
    custodyAmount: '',
    cashRepayment: '',
    notes: '',
  });

  const [expenses, setExpenses] = useState<Expenses>({
    maintenance: 0,
    trafficFines: 0,
    tips: 0,
    fuel: 0,
    scale: 0,
    roadTolls: 0,
  });

  useEffect(() => {
    if (initialData) {
      setFormData({
        id: initialData.id,
        date: initialData.date.split('T')[0],
        driverName: initialData.driverName,
        vehicleNumber: initialData.vehicleNumber,
        supervisor: initialData.supervisor,
        branchesCount: initialData.branchesCount.toString(),
        route: initialData.route,
        custodyAmount: initialData.custodyAmount.toString(),
        cashRepayment: initialData.cashRepayment ? initialData.cashRepayment.toString() : '',
        notes: initialData.notes || '',
      });
      setExpenses(initialData.expenses);
    }
  }, [initialData]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const totalExpenses = Number(expenses.fuel) + Number(expenses.roadTolls) + Number(expenses.scale) + Number(expenses.maintenance) + Number(expenses.tips) + Number(expenses.trafficFines);
    const custody = Number(formData.custodyAmount) || 0;
    const cash = Number(formData.cashRepayment) || 0;
    const netBalance = (totalExpenses + cash) - custody;
    let settlementDate = initialData?.settlementDate;
    if (netBalance === 0) {
        settlementDate = formData.date;
    }

    const transaction = calculateTransaction({
      id: formData.id || undefined,
      date: formData.date,
      driverName: formData.driverName,
      vehicleNumber: formData.vehicleNumber,
      supervisor: formData.supervisor,
      branchesCount: Number(formData.branchesCount) || 0,
      route: formData.route,
      custodyAmount: Number(formData.custodyAmount) || 0,
      cashRepayment: Number(formData.cashRepayment) || 0,
      settlementDate: settlementDate,
      expenses: {
        maintenance: Number(expenses.maintenance),
        trafficFines: Number(expenses.trafficFines),
        tips: Number(expenses.tips),
        fuel: Number(expenses.fuel),
        scale: Number(expenses.scale),
        roadTolls: Number(expenses.roadTolls),
      },
      notes: formData.notes
    });
    onSave(transaction);
    onClose();
  };

  const handleExpenseChange = (key: keyof Expenses, value: string) => setExpenses(prev => ({ ...prev, [key]: value }));
  const val = (v: any) => (v === 0 || v === '0') ? '' : v;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center p-6 border-b sticky top-0 bg-white z-10">
          <h2 className="text-3xl font-bold text-slate-800 flex items-center gap-2">
            {initialData ? <Edit className="w-8 h-8 text-blue-600" /> : <PlusCircle className="w-8 h-8 text-blue-600" />}
            {initialData ? 'تعديل الحركة' : 'تسجيل حركة جديدة'}
          </h2>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full transition-colors"><X className="w-8 h-8 text-slate-500" /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-8">
          <div className="bg-blue-50/50 p-6 rounded-xl border border-blue-100">
            <h3 className="text-lg font-bold text-blue-800 mb-4 pb-2 border-b border-blue-100">بيانات الرحلة الأساسية</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <InputGroup label="التاريخ" type="date" value={formData.date} onChange={(e: any) => setFormData({...formData, date: e.target.value})} />
              <InputGroup label="اسم السائق" type="text" placeholder="مثال: محمود ربيع" value={formData.driverName} onChange={(e: any) => setFormData({...formData, driverName: e.target.value})} />
              <InputGroup label="رقم السيارة" type="text" placeholder="مثال: 4129" value={formData.vehicleNumber} onChange={(e: any) => setFormData({...formData, vehicleNumber: e.target.value})} />
              <InputGroup label="المشرف" type="text" placeholder="مثال: محي" value={formData.supervisor} onChange={(e: any) => setFormData({...formData, supervisor: e.target.value})} />
              <InputGroup label="عدد الفروع" type="number" placeholder="مثال: 9" value={val(formData.branchesCount)} onChange={(e: any) => setFormData({...formData, branchesCount: e.target.value})} />
              <InputGroup label="خط السير" type="text" placeholder="مثال: أسوان" value={formData.route} onChange={(e: any) => setFormData({...formData, route: e.target.value})} />
              <div className="col-span-1 lg:col-span-2 grid grid-cols-2 gap-6">
                 <InputGroup label="العهدة (المبلغ المستلم)" placeholder="0" value={val(formData.custodyAmount)} onChange={(e: any) => setFormData({...formData, custodyAmount: e.target.value})} />
                 <InputGroup label="نقدي (تم توريده)" placeholder="0" value={val(formData.cashRepayment)} onChange={(e: any) => setFormData({...formData, cashRepayment: e.target.value})} />
              </div>
            </div>
          </div>
          <div className="bg-orange-50/50 p-6 rounded-xl border border-orange-100">
            <h3 className="text-lg font-bold text-orange-800 mb-4 pb-2 border-b border-orange-100">تفاصيل المصاريف (الفواتير)</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
              <InputGroup label="كارتة طريق" value={val(expenses.roadTolls)} onChange={(e: any) => handleExpenseChange('roadTolls', e.target.value)} />
              <InputGroup label="ميزان" value={val(expenses.scale)} onChange={(e: any) => handleExpenseChange('scale', e.target.value)} />
              <InputGroup label="سولار (وقود)" value={val(expenses.fuel)} onChange={(e: any) => handleExpenseChange('fuel', e.target.value)} />
               <InputGroup label="اكرامية" value={val(expenses.tips)} onChange={(e: any) => handleExpenseChange('tips', e.target.value)} />
              <InputGroup label="مصالحة مرورية" value={val(expenses.trafficFines)} onChange={(e: any) => handleExpenseChange('trafficFines', e.target.value)} />
              <InputGroup label="صيانة" value={val(expenses.maintenance)} onChange={(e: any) => handleExpenseChange('maintenance', e.target.value)} />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-base font-bold text-slate-700">ملاحظات إضافية</label>
            <textarea value={formData.notes} onChange={(e) => setFormData({...formData, notes: e.target.value})} rows={3} className="w-full bg-white text-slate-900 border border-slate-300 rounded-lg px-4 py-3 text-lg focus:ring-2 focus:ring-blue-500 outline-none placeholder:text-slate-400"></textarea>
          </div>
          <div className="pt-4 border-t flex justify-end gap-3">
             <button type="button" onClick={onClose} className="px-8 py-3 rounded-lg text-slate-600 font-medium hover:bg-slate-100 transition-colors text-lg">إلغاء</button>
            <button type="submit" className="px-8 py-3 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700 transition-colors flex items-center gap-2 shadow-lg shadow-blue-200 text-lg"><Save className="w-6 h-6" />{initialData ? 'حفظ التعديلات' : 'حفظ البيانات'}</button>
          </div>
        </form>
      </div>
    </div>
  );
};
export default TransactionForm;`,
  'components/TransactionTable.tsx': `import React, { useState, useMemo } from 'react';
import { Transaction, BalanceStatus, Expenses } from '../types';
import { formatCurrency, formatDate, calculateTransaction, toArabicNumerals, getArabicDayName } from '../utils';
import { Trash2, Edit, Check } from 'lucide-react';

interface TransactionTableProps {
  transactions: Transaction[];
  onDelete: (id: string) => void;
  onEdit: (transaction: Transaction) => void;
  onCashUpdate: (id: string, value: number) => void;
  onQuickAdd: (transaction: Transaction) => void;
  onSettlementDateUpdate: (id: string, date: string) => void;
}

const TransactionTable: React.FC<TransactionTableProps> = ({ transactions, onDelete, onEdit, onCashUpdate, onQuickAdd, onSettlementDateUpdate }) => {
  const defaultNewRow = {
    date: new Date().toISOString().split('T')[0],
    driverName: '',
    vehicleNumber: '',
    supervisor: '',
    branchesCount: '',
    route: '',
    custodyAmount: '',
    cashRepayment: '',
    expenses: { fuel: '', roadTolls: '', scale: '', maintenance: '', tips: '', trafficFines: '' },
    notes: ''
  };

  const [newRow, setNewRow] = useState(defaultNewRow);
  const [dailyManualInputs, setDailyManualInputs] = useState<Record<string, string>>({});

  const liveCalculations = useMemo(() => {
    const expenses = {
      fuel: Number(newRow.expenses.fuel) || 0,
      roadTolls: Number(newRow.expenses.roadTolls) || 0,
      scale: Number(newRow.expenses.scale) || 0,
      maintenance: Number(newRow.expenses.maintenance) || 0,
      tips: Number(newRow.expenses.tips) || 0,
      trafficFines: Number(newRow.expenses.trafficFines) || 0,
    };
    
    const totalExpenses = Object.values(expenses).reduce((a, b) => a + b, 0);
    const custody = Number(newRow.custodyAmount) || 0;
    const cash = Number(newRow.cashRepayment) || 0;
    const netBalance = (totalExpenses + cash) - custody;

    return { totalExpenses, netBalance };
  }, [newRow]);

  const dailyTotals = useMemo(() => {
    const totals: Record<string, any> = {};
    transactions.forEach(t => {
      const dateKey = t.date.split('T')[0];
      if (!totals[dateKey]) {
        totals[dateKey] = {
          custody: 0,
          ahmedCustody: 0,
          fuel: 0, roadTolls: 0, scale: 0, maintenance: 0, tips: 0, trafficFines: 0,
          totalExpenses: 0, cashRepayment: 0, netBalance: 0
        };
      }
      totals[dateKey].custody += t.custodyAmount;
      if (t.supervisor && t.supervisor.includes('احمد')) {
        totals[dateKey].ahmedCustody += t.custodyAmount;
      }
      totals[dateKey].fuel += (t.expenses.fuel || 0);
      totals[dateKey].roadTolls += (t.expenses.roadTolls || 0);
      totals[dateKey].scale += (t.expenses.scale || 0);
      totals[dateKey].maintenance += (t.expenses.maintenance || 0);
      totals[dateKey].tips += (t.expenses.tips || 0);
      totals[dateKey].trafficFines += (t.expenses.trafficFines || 0);
      totals[dateKey].totalExpenses += t.totalExpenses;
      totals[dateKey].cashRepayment += (t.cashRepayment || 0);
      totals[dateKey].netBalance += t.netBalance;
    });
    return totals;
  }, [transactions]);

  const handleQuickSave = () => {
    if (!newRow.driverName) return;
    const expensesSum = 
      (Number(newRow.expenses.fuel) || 0) +
      (Number(newRow.expenses.roadTolls) || 0) +
      (Number(newRow.expenses.scale) || 0) +
      (Number(newRow.expenses.maintenance) || 0) +
      (Number(newRow.expenses.tips) || 0) +
      (Number(newRow.expenses.trafficFines) || 0);
    
    const calcNet = (expensesSum + (Number(newRow.cashRepayment) || 0)) - (Number(newRow.custodyAmount) || 0);
    const settlementDate = calcNet === 0 ? newRow.date : undefined;

    const transaction = calculateTransaction({
      date: newRow.date,
      driverName: newRow.driverName,
      vehicleNumber: newRow.vehicleNumber,
      supervisor: newRow.supervisor,
      branchesCount: Number(newRow.branchesCount) || 0,
      route: newRow.route,
      custodyAmount: Number(newRow.custodyAmount) || 0,
      cashRepayment: Number(newRow.cashRepayment) || 0,
      settlementDate: settlementDate,
      expenses: {
        fuel: Number(newRow.expenses.fuel) || 0,
        roadTolls: Number(newRow.expenses.roadTolls) || 0,
        scale: Number(newRow.expenses.scale) || 0,
        maintenance: Number(newRow.expenses.maintenance) || 0,
        tips: Number(newRow.expenses.tips) || 0,
        trafficFines: Number(newRow.expenses.trafficFines) || 0,
      },
      notes: newRow.notes
    });

    onQuickAdd(transaction);
    setNewRow(defaultNewRow);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleQuickSave();
  };

  const updateNewRow = (field: string, value: any) => setNewRow(prev => ({ ...prev, [field]: value }));
  const updateNewExpense = (field: keyof Expenses, value: any) => setNewRow(prev => ({ ...prev, expenses: { ...prev.expenses, [field]: value } }));

  const renderBalanceCell = (amount: number, status: string | BalanceStatus, isHeader = false) => {
      let colorClass = "bg-slate-100 text-slate-600"; 
      let label = "خالص";
      if (amount > 0) {
        colorClass = "bg-yellow-100 text-yellow-900 font-bold border-yellow-300";
        label = "له";
      } else if (amount < 0) {
        colorClass = "bg-red-100 text-red-900 font-bold border-red-300";
        label = "عليه";
      } else {
         colorClass = "bg-green-100 text-green-900 font-bold border-green-300";
      }
      return (
        <div className={\`px-2 py-2 rounded-lg border text-center text-lg flex flex-col items-center justify-center min-w-[100px] \${colorClass}\`}>
          <span className="text-xl font-black">{formatCurrency(Math.abs(amount))}</span>
          <span className="text-sm opacity-80 mt-0.5">{label}</span>
        </div>
      );
  };

  // Increased font size for table inputs
  const inputStyle = "w-full text-lg px-2 py-2 border border-slate-300 rounded bg-white text-slate-900 focus:ring-2 focus:ring-blue-500 outline-none transition-shadow placeholder:text-slate-400";

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 flex flex-col max-h-[75vh]">
      <div className="overflow-auto flex-1 scrollbar-hide">
        {/* Increased base text size to text-lg */}
        <table className="w-full text-lg text-right border-collapse relative">
          {/* Increased header text size to text-xl */}
          <thead className="bg-slate-50 text-slate-700 border-b border-slate-200 font-bold sticky top-0 z-10 shadow-sm text-xl">
            <tr>
              <th className="px-3 py-4 whitespace-nowrap bg-slate-50 w-20">اليوم</th>
              <th className="px-3 py-4 whitespace-nowrap bg-slate-50 min-w-[120px]">التاريخ</th>
              <th className="px-3 py-4 whitespace-nowrap bg-slate-50 min-w-[150px]">السائق</th>
              <th className="px-3 py-4 whitespace-nowrap bg-slate-50 min-w-[100px]">السيارة</th>
              <th className="px-3 py-4 whitespace-nowrap bg-slate-50 min-w-[100px]">المشرف</th>
              <th className="px-3 py-4 whitespace-nowrap bg-slate-50 w-24">الفروع</th>
              <th className="px-3 py-4 whitespace-nowrap bg-slate-50 min-w-[130px]">الخط</th>
              <th className="px-3 py-4 whitespace-nowrap text-blue-800 bg-blue-50/50 min-w-[110px]">العهدة</th>
              <th className="px-2 py-4 whitespace-nowrap text-lg text-slate-600 bg-slate-50 w-24">كارتة</th>
              <th className="px-2 py-4 whitespace-nowrap text-lg text-slate-600 bg-slate-50 w-24">ميزان</th>
              <th className="px-2 py-4 whitespace-nowrap text-lg text-slate-600 bg-slate-50 w-24">سولار</th>
              <th className="px-2 py-4 whitespace-nowrap text-lg text-slate-600 bg-slate-50 w-24">اكرامية</th>
              <th className="px-2 py-4 whitespace-nowrap text-lg text-slate-600 bg-slate-50 w-24">مصالحة</th>
              <th className="px-2 py-4 whitespace-nowrap text-lg text-slate-600 bg-slate-50 w-24">صيانة</th>
              <th className="px-3 py-4 whitespace-nowrap font-bold text-slate-900 bg-slate-50 min-w-[120px]">المصاريف</th>
              <th className="px-3 py-4 whitespace-nowrap text-green-800 bg-green-50/50 w-28">نقدي</th>
              <th className="px-3 py-4 whitespace-nowrap text-slate-700 bg-slate-50 min-w-[130px]">تاريخ التسوية</th>
              <th className="px-3 py-4 whitespace-nowrap font-bold bg-slate-50 min-w-[120px]">الصافي</th>
              <th className="px-3 py-4 whitespace-nowrap font-bold text-indigo-800 bg-indigo-50/50 min-w-[120px]">تراكمي</th>
              <th className="px-3 py-4 whitespace-nowrap bg-slate-50 min-w-[180px]">ملاحظات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-lg">
            {transactions.map((t, index) => {
              const cumBal = t.cumulativeBalance || 0;
              const dateKey = t.date.split('T')[0];
              const isNewDay = index > 0 && dateKey !== transactions[index - 1].date.split('T')[0];
              const isLastOfDay = index === transactions.length - 1 || dateKey !== transactions[index + 1].date.split('T')[0];
              
              let rowClass = "hover:bg-slate-50 transition-colors group";
              if (t.supervisor && t.supervisor.includes('احمد')) {
                rowClass = "bg-amber-100 hover:bg-amber-200 transition-colors group";
              }

              let driverColorClass = "text-slate-900";
              if (t.netBalance > 0) driverColorClass = "text-yellow-600";
              else if (t.netBalance < 0) driverColorClass = "text-red-600";
              else driverColorClass = "text-green-600";

              return (
                <React.Fragment key={t.id}>
                  <tr className={\`\${rowClass} \${isNewDay ? '!border-t-2 !border-slate-900' : ''}\`}>
                    <td className="px-3 py-4 text-slate-500 font-medium bg-slate-50/50">{getArabicDayName(t.date)}</td>
                    <td className="px-3 py-4 whitespace-nowrap font-medium">{formatDate(t.date)}</td>
                    <td className={\`px-3 py-4 font-bold \${driverColorClass}\`}>{t.driverName}</td>
                    {/* Increased to text-xl */}
                    <td className="px-3 py-4 font-bold text-slate-700 text-xl">{toArabicNumerals(t.vehicleNumber)}</td>
                    <td className="px-3 py-4 text-slate-700">{t.supervisor}</td>
                    {/* Increased to text-2xl */}
                    <td className="px-3 py-4 text-center font-bold text-2xl text-slate-900">{toArabicNumerals(t.branchesCount) || '-'}</td>
                    <td className="px-3 py-4">{t.route}</td>
                    {/* Increased to text-2xl */}
                    <td className="px-3 py-4 font-bold text-blue-700 bg-blue-50/30 text-2xl">{formatCurrency(t.custodyAmount)}</td>
                    
                    {/* Expense columns increased to text-2xl */}
                    <td className="px-2 py-4 font-bold text-slate-900 whitespace-nowrap text-center text-2xl">{t.expenses.roadTolls ? toArabicNumerals(t.expenses.roadTolls) : '-'}</td>
                    <td className="px-2 py-4 font-bold text-slate-900 whitespace-nowrap text-center text-2xl">{t.expenses.scale ? toArabicNumerals(t.expenses.scale) : '-'}</td>
                    <td className="px-2 py-4 font-bold text-slate-900 whitespace-nowrap text-center text-2xl">{t.expenses.fuel ? toArabicNumerals(t.expenses.fuel) : '-'}</td>
                    <td className="px-2 py-4 font-bold text-slate-900 whitespace-nowrap text-center text-2xl">{t.expenses.tips ? toArabicNumerals(t.expenses.tips) : '-'}</td>
                    <td className="px-2 py-4 font-bold text-slate-900 whitespace-nowrap text-center text-2xl">{t.expenses.trafficFines ? toArabicNumerals(t.expenses.trafficFines) : '-'}</td>
                    <td className="px-2 py-4 font-bold text-slate-900 whitespace-nowrap text-center text-2xl">{t.expenses.maintenance ? toArabicNumerals(t.expenses.maintenance) : '-'}</td>

                    <td className="px-3 py-4 font-bold text-slate-900 text-center text-2xl">{formatCurrency(t.totalExpenses)}</td>
                    
                    <td className="px-3 py-4 bg-green-50/30">
                      <input type="number" value={t.cashRepayment === 0 ? '' : t.cashRepayment} placeholder="-" onChange={(e) => onCashUpdate(t.id, Number(e.target.value))} className="w-24 px-2 py-1 text-lg text-center font-bold text-green-700 bg-white/50 border border-green-300 rounded focus:ring-1 focus:ring-green-500 outline-none" />
                    </td>
                    <td className="px-3 py-4">
                      <input type="date" value={t.settlementDate ? t.settlementDate.split('T')[0] : ''} onChange={(e) => onSettlementDateUpdate(t.id, e.target.value)} className="w-36 bg-transparent text-base text-slate-600 border-none focus:ring-0 text-center" />
                    </td>
                    <td className="px-3 py-4">{renderBalanceCell(t.netBalance, t.status)}</td>
                    <td className="px-3 py-4 bg-indigo-50/20">{renderBalanceCell(cumBal, 'BALANCED')}</td>
                    <td className="px-3 py-4 relative">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-700 truncate max-w-[160px]" title={t.notes}>{t.notes || '-'}</span>
                        <div className="flex items-center opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={() => onEdit(t)} className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded"><Edit className="w-6 h-6" /></button>
                          <button onClick={() => onDelete(t.id)} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"><Trash2 className="w-6 h-6" /></button>
                        </div>
                      </div>
                    </td>
                  </tr>
                  {isLastOfDay && dailyTotals[dateKey] && (() => {
                     const total = dailyTotals[dateKey];
                     const adjustedCustody = total.custody - total.ahmedCustody;
                     const manualAmount = Number(dailyManualInputs[dateKey]) || 0;
                     const difference = manualAmount - adjustedCustody;
                     return (
                      <tr className="bg-slate-800 text-white font-bold border-t-2 border-slate-900">
                         <td className="px-3 py-3 text-center" colSpan={7}>
                            <div className="flex flex-col gap-1 items-start">
                               <span className="text-lg">إجمالي يوم {formatDate(t.date)} ({getArabicDayName(t.date)})</span>
                               <span className="text-sm font-normal text-slate-300">(العهدة: {formatCurrency(total.custody)} | ماعدا أحمد: {formatCurrency(adjustedCustody)})</span>
                            </div>
                         </td>
                         <td className="px-3 py-3 text-2xl text-blue-200">{formatCurrency(total.custody)}</td>
                         <td className="px-2 py-3 text-center text-2xl">{toArabicNumerals(total.roadTolls)}</td>
                         <td className="px-2 py-3 text-center text-2xl">{toArabicNumerals(total.scale)}</td>
                         <td className="px-2 py-3 text-center text-2xl">{toArabicNumerals(total.fuel)}</td>
                         <td className="px-2 py-3 text-center text-2xl">{toArabicNumerals(total.tips)}</td>
                         <td className="px-2 py-3 text-center text-2xl">{toArabicNumerals(total.trafficFines)}</td>
                         <td className="px-2 py-3 text-center text-2xl">{toArabicNumerals(total.maintenance)}</td>
                         <td className="px-3 py-3 text-center text-2xl text-orange-200">{formatCurrency(total.totalExpenses)}</td>
                         <td className="px-3 py-3 text-center text-2xl text-green-200">{formatCurrency(total.cashRepayment)}</td>
                         <td colSpan={1}></td>
                         <td className="px-3 py-3 text-center" colSpan={4}>
                            <div className="flex items-center gap-4 justify-end px-4">
                               <div className="flex flex-col items-center"><span className="text-sm text-slate-400 mb-1">العهدة (بدون أحمد)</span><span className="text-xl text-blue-200">{formatCurrency(adjustedCustody)}</span></div>
                               <span className="text-2xl">-</span>
                               <div className="flex flex-col items-center"><span className="text-sm text-slate-400 mb-1">المبلغ (يدوي)</span><input type="number" value={dailyManualInputs[dateKey] || ''} onChange={(e) => setDailyManualInputs(prev => ({...prev, [dateKey]: e.target.value}))} className="w-28 px-2 py-1 text-center text-slate-900 rounded font-bold bg-white border border-white focus:ring-2 focus:ring-blue-500 text-lg" placeholder="0" /></div>
                               <span className="text-2xl">=</span>
                               <div className="flex flex-col items-center"><span className="text-sm text-slate-400 mb-1">المتبقي</span><span className={\`text-2xl font-bold \${difference < 0 ? 'text-red-400' : 'text-green-400'}\`}>{formatCurrency(difference)}</span></div>
                            </div>
                         </td>
                      </tr>
                     );
                  })()}
                </React.Fragment>
              );
            })}
            <tr className="bg-white border-t border-slate-200 hover:bg-slate-50 transition-colors">
               <td className="px-2 py-2 text-center text-slate-400 text-base">{newRow.date ? getArabicDayName(newRow.date) : '-'}</td>
               <td className="px-2 py-2"><input type="date" value={newRow.date} onChange={e => updateNewRow('date', e.target.value)} onKeyDown={handleKeyDown} className={inputStyle} /></td>
               <td className="px-2 py-2"><input type="text" placeholder="اسم السائق" value={newRow.driverName} onChange={e => updateNewRow('driverName', e.target.value)} onKeyDown={handleKeyDown} className={inputStyle} /></td>
               <td className="px-2 py-2"><input type="text" placeholder="رقم السيارة" value={newRow.vehicleNumber} onChange={e => updateNewRow('vehicleNumber', e.target.value)} onKeyDown={handleKeyDown} className={inputStyle} /></td>
               <td className="px-2 py-2"><input type="text" placeholder="المشرف" value={newRow.supervisor} onChange={e => updateNewRow('supervisor', e.target.value)} onKeyDown={handleKeyDown} className={inputStyle} /></td>
               <td className="px-2 py-2"><input type="number" placeholder="عدد" value={newRow.branchesCount} onChange={e => updateNewRow('branchesCount', e.target.value)} onKeyDown={handleKeyDown} className={inputStyle} /></td>
               <td className="px-2 py-2"><input type="text" placeholder="خط السير" value={newRow.route} onChange={e => updateNewRow('route', e.target.value)} onKeyDown={handleKeyDown} className={inputStyle} /></td>
               <td className="px-2 py-2 bg-blue-50/30"><input type="number" placeholder="العهدة" value={newRow.custodyAmount} onChange={e => updateNewRow('custodyAmount', e.target.value)} onKeyDown={handleKeyDown} className={\`\${inputStyle} text-blue-700 font-bold\`} /></td>
               <td className="px-1 py-2"><input type="number" placeholder="كارتة" value={newRow.expenses.roadTolls} onChange={e => updateNewExpense('roadTolls', e.target.value)} onKeyDown={handleKeyDown} className={\`\${inputStyle} text-center\`} /></td>
               <td className="px-1 py-2"><input type="number" placeholder="ميزان" value={newRow.expenses.scale} onChange={e => updateNewExpense('scale', e.target.value)} onKeyDown={handleKeyDown} className={\`\${inputStyle} text-center\`} /></td>
               <td className="px-1 py-2"><input type="number" placeholder="سولار" value={newRow.expenses.fuel} onChange={e => updateNewExpense('fuel', e.target.value)} onKeyDown={handleKeyDown} className={\`\${inputStyle} text-center\`} /></td>
               <td className="px-1 py-2"><input type="number" placeholder="اكرامية" value={newRow.expenses.tips} onChange={e => updateNewExpense('tips', e.target.value)} onKeyDown={handleKeyDown} className={\`\${inputStyle} text-center\`} /></td>
               <td className="px-1 py-2"><input type="number" placeholder="مصالحة" value={newRow.expenses.trafficFines} onChange={e => updateNewExpense('trafficFines', e.target.value)} onKeyDown={handleKeyDown} className={\`\${inputStyle} text-center\`} /></td>
               <td className="px-1 py-2"><input type="number" placeholder="صيانة" value={newRow.expenses.maintenance} onChange={e => updateNewExpense('maintenance', e.target.value)} onKeyDown={handleKeyDown} className={\`\${inputStyle} text-center\`} /></td>
               <td className="px-3 py-4 font-bold text-slate-900 text-center text-2xl">{liveCalculations.totalExpenses > 0 ? formatCurrency(liveCalculations.totalExpenses) : '-'}</td>
               <td className="px-2 py-2 bg-green-50/30"><input type="number" placeholder="نقدي" value={newRow.cashRepayment} onChange={e => updateNewRow('cashRepayment', e.target.value)} onKeyDown={handleKeyDown} className={\`\${inputStyle} text-center text-green-700 font-bold border-green-300\`} /></td>
               <td className="px-2 py-2 text-center text-slate-300">-</td>
               <td className="px-3 py-4">
                 <div className={\`px-2 py-2 rounded-lg border text-center text-lg flex flex-col items-center justify-center min-w-[100px] \${liveCalculations.netBalance > 0 ? 'bg-yellow-100 text-yellow-900 font-bold border-yellow-300' : liveCalculations.netBalance < 0 ? 'bg-red-100 text-red-900 font-bold border-red-300' : 'bg-green-100 text-green-900 font-bold border-green-300'}\`}>
                    <span className="text-xl font-black">{liveCalculations.netBalance !== 0 ? formatCurrency(Math.abs(liveCalculations.netBalance)) : '-'}</span>
                    <span className="text-sm opacity-80 mt-0.5">{liveCalculations.netBalance > 0 ? 'له' : liveCalculations.netBalance < 0 ? 'عليه' : 'خالص'}</span>
                 </div>
               </td>
               <td className="px-3 py-4 text-center text-slate-300">-</td>
               <td className="px-2 py-2 relative flex items-center gap-2">
                 <input type="text" placeholder="ملاحظات" value={newRow.notes} onChange={e => updateNewRow('notes', e.target.value)} onKeyDown={handleKeyDown} className={inputStyle} />
                 <button onClick={handleQuickSave} disabled={!newRow.driverName} className="p-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"><Check className="w-6 h-6" /></button>
               </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default TransactionTable;`,
  'App.tsx': `import React, { useState, useMemo, useEffect } from 'react';
import { 
  Plus, 
  FileSpreadsheet, 
  Download, 
  TrendingUp, 
  Wallet, 
  AlertCircle, 
  Truck,
  Code,
  Save,
  UploadCloud,
  Search
} from 'lucide-react';
import * as XLSX from 'xlsx';
import TransactionTable from './components/TransactionTable';
import TransactionForm from './components/TransactionForm';
import StatCard from './components/StatCard';
import { SourceCodeViewer } from './components/SourceCodeViewer';
import { Transaction, EXCEL_HEADERS } from './types';
import { calculateTransaction, calculateCumulativeBalances, formatCurrency, getArabicDayName } from './utils';

// Initial Data cleared as requested
const INITIAL_DATA_RAW: any[] = [];

const INITIAL_DATA = INITIAL_DATA_RAW.map((d, i) => calculateTransaction({
  ...d,
  id: \`init-\${i}\`,
  date: new Date('2025-12-05').toISOString(),
  notes: ''
}));

function App() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [isCodeViewOpen, setIsCodeViewOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Load initial data on mount
  useEffect(() => {
    const saved = localStorage.getItem('abu_omar_transactions');
    if (saved) {
      setTransactions(JSON.parse(saved));
    } else {
      setTransactions(INITIAL_DATA);
    }
  }, []);

  // Save to local storage whenever transactions change
  useEffect(() => {
    localStorage.setItem('abu_omar_transactions', JSON.stringify(transactions));
  }, [transactions]);

  const handleSaveTransaction = (transaction: Transaction) => {
    setTransactions(prev => {
      let updated;
      if (editingTransaction) {
        updated = prev.map(t => t.id === transaction.id ? transaction : t);
      } else {
        // Append new transactions to the END
        updated = [...prev, transaction];
      }
      setEditingTransaction(null);
      return updated;
    });
  };

  const handleDeleteTransaction = (id: string) => {
    if (window.confirm('هل أنت متأكد من حذف هذه الحركة؟')) {
      setTransactions(prev => prev.filter(t => t.id !== id));
    }
  };

  const handleEditTransaction = (transaction: Transaction) => {
    setEditingTransaction(transaction);
    setIsFormOpen(true);
  };

  const handleInlineCashUpdate = (id: string, val: number) => {
    setTransactions(prev => prev.map(t => {
      if (t.id === id) {
        // When cash is entered, auto-set Settlement Date to Today if not already set or if cash changed
        const today = new Date().toISOString();
        return calculateTransaction({ 
          ...t, 
          cashRepayment: val,
          settlementDate: val > 0 ? today : t.settlementDate 
        });
      }
      return t;
    }));
  };

  const handleInlineSettlementDateUpdate = (id: string, date: string) => {
    setTransactions(prev => prev.map(t => {
      if (t.id === id) {
        return { ...t, settlementDate: date };
      }
      return t;
    }));
  };

  const handleImportExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const bstr = evt.target?.result;
      const wb = XLSX.read(bstr, { type: 'binary', cellDates: true });
      const wsname = wb.SheetNames[0];
      const ws = wb.Sheets[wsname];
      const data = XLSX.utils.sheet_to_json(ws, { header: 1 }) as any[][];
      
      const headerRow = data[0] as string[];
      const hasDayColumn = headerRow && (headerRow[0] === 'اليوم' || headerRow[0] === 'Day');
      const offset = hasDayColumn ? 1 : 0;

      const newTransactions: Transaction[] = (data.slice(1) as any[]).map((row: any) => {
        const expenses = {
          roadTolls: Number(row[7 + offset]) || 0,
          scale: Number(row[8 + offset]) || 0,
          fuel: Number(row[9 + offset]) || 0,
          tips: Number(row[10 + offset]) || 0,
          trafficFines: Number(row[11 + offset]) || 0,
          maintenance: Number(row[12 + offset]) || 0,
        };

        const dateVal = row[0 + offset];
        const dateStr = dateVal ? new Date(dateVal).toISOString() : new Date().toISOString();
        const settlementVal = row[15 + offset];

        return calculateTransaction({
          date: dateStr,
          driverName: row[1 + offset] || '',
          vehicleNumber: row[2 + offset] || '',
          supervisor: row[3 + offset] || '',
          branchesCount: Number(row[4 + offset]) || 0,
          route: row[5 + offset] || '',
          custodyAmount: Number(row[6 + offset]) || 0,
          expenses,
          cashRepayment: Number(row[14 + offset]) || 0,
          settlementDate: settlementVal ? new Date(settlementVal).toISOString() : undefined,
          notes: row[18 + offset] || ''
        });
      });

      setTransactions(prev => [...prev, ...newTransactions]);
    };
    reader.readAsBinaryString(file);
  };

  const handleExportExcel = () => {
    const processedData = calculateCumulativeBalances(transactions).map(t => [
      getArabicDayName(t.date),
      t.date.split('T')[0],
      t.driverName,
      t.vehicleNumber,
      t.supervisor,
      t.branchesCount,
      t.route,
      t.custodyAmount,
      t.expenses.roadTolls,
      t.expenses.scale,
      t.expenses.fuel,
      t.expenses.tips,
      t.expenses.trafficFines,
      t.expenses.maintenance,
      t.totalExpenses,
      t.cashRepayment,
      t.settlementDate ? t.settlementDate.split('T')[0] : '',
      t.netBalance,
      t.cumulativeBalance,
      t.notes
    ]);

    const ws = XLSX.utils.aoa_to_sheet([EXCEL_HEADERS, ...processedData]);
    ws['!cols'] = [
      { wch: 10 },
      { wch: 12 }, { wch: 20 }, { wch: 10 }, { wch: 15 }, { wch: 8 }, 
      { wch: 15 }, { wch: 12 }, { wch: 8 }, { wch: 8 }, { wch: 8 }, 
      { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 12 }, { wch: 12 }, { wch: 12 },
      { wch: 12 }, { wch: 15 }, { wch: 30 }
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "العمليات");
    XLSX.writeFile(wb, "تقرير_حركات_السائقين.xlsx", { cellDates: true });
  };

  const handleBackupData = () => {
    const dataStr = JSON.stringify(transactions, null, 2);
    const blob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = \`abu_omar_backup_\${new Date().toISOString().split('T')[0]}.json\`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleRestoreBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        if (Array.isArray(json)) {
          if (window.confirm('سيتم استبدال البيانات الحالية بالنسخة الاحتياطية. هل أنت متأكد؟')) {
            setTransactions(json);
          }
        } else {
          alert('ملف النسخة الاحتياطية غير صالح');
        }
      } catch (err) {
        alert('حدث خطأ أثناء قراءة الملف');
      }
    };
    reader.readAsText(file);
  };

  const processedTransactions = useMemo(() => {
    let filtered = transactions;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      filtered = transactions.filter(t => 
        t.driverName.toLowerCase().includes(q) ||
        t.vehicleNumber.includes(q) ||
        t.route.includes(q) ||
        t.supervisor.includes(q)
      );
    }
    return calculateCumulativeBalances(filtered);
  }, [transactions, searchQuery]);

  const stats = useMemo(() => {
    const totalCustody = transactions.reduce((acc, t) => acc + t.custodyAmount, 0);
    const totalExpenses = transactions.reduce((acc, t) => acc + t.totalExpenses, 0);
    const totalCash = transactions.reduce((acc, t) => acc + (t.cashRepayment || 0), 0);
    const netTotal = (totalExpenses + totalCash) - totalCustody;
    return { totalCustody, totalExpenses, totalCash, netTotal };
  }, [transactions]);

  return (
    <div className="min-h-screen bg-slate-50 font-sans" dir="rtl">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20 shadow-sm">
        <div className="max-w-[1920px] mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-blue-600 p-2.5 rounded-xl shadow-lg shadow-blue-200">
              <Truck className="w-8 h-8 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-black text-slate-800 tracking-tight">أبو عمر</h1>
              <p className="text-sm text-slate-500 font-medium">نظام إدارة عهد السائقين</p>
            </div>
          </div>

          <div className="flex-1 max-w-2xl mx-4">
             <div className="relative group">
                <input 
                  type="text" 
                  placeholder="بحث باسم السائق، رقم السيارة، المشرف، أو خط السير..." 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-slate-100 border-2 border-transparent focus:bg-white focus:border-blue-500 rounded-xl px-12 py-3 text-lg transition-all outline-none text-slate-800 placeholder:text-slate-400"
                />
                <Search className="w-6 h-6 text-slate-400 absolute right-4 top-1/2 -translate-y-1/2 group-focus-within:text-blue-500 transition-colors" />
             </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsCodeViewOpen(true)}
              className="p-3 text-slate-600 hover:bg-slate-100 rounded-lg transition-all border border-transparent hover:border-slate-200"
              title="عرض الكود المصدري"
            >
              <Code className="w-6 h-6" />
            </button>

            <div className="h-10 w-px bg-slate-200 mx-1"></div>

             <label className="p-3 text-slate-600 hover:bg-slate-100 rounded-lg transition-all cursor-pointer border border-transparent hover:border-slate-200" title="استعادة نسخة احتياطية">
              <UploadCloud className="w-6 h-6" />
              <input type="file" accept=".json" onChange={handleRestoreBackup} className="hidden" />
            </label>

            <button
              onClick={handleBackupData}
              className="p-3 text-slate-600 hover:bg-slate-100 rounded-lg transition-all border border-transparent hover:border-slate-200"
              title="حفظ نسخة احتياطية"
            >
              <Save className="w-6 h-6" />
            </button>

            <div className="h-10 w-px bg-slate-200 mx-1"></div>

            <label className="flex items-center gap-2 px-5 py-3 bg-white border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer transition-all shadow-sm hover:shadow text-base font-bold">
              <FileSpreadsheet className="w-5 h-5 text-green-600" />
              <span>استيراد</span>
              <input type="file" accept=".xlsx, .xls" onChange={handleImportExcel} className="hidden" />
            </label>
            
            <button
              onClick={handleExportExcel}
              className="flex items-center gap-2 px-5 py-3 bg-white border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 transition-all shadow-sm hover:shadow text-base font-bold"
            >
              <Download className="w-5 h-5 text-blue-600" />
              <span>تصدير</span>
            </button>
            
            <button
              onClick={() => { setEditingTransaction(null); setIsFormOpen(true); }}
              className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 shadow-lg shadow-blue-200 transition-all transform hover:scale-[1.02] active:scale-95 text-base font-bold"
            >
              <Plus className="w-6 h-6" />
              <span>حركة جديدة</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1920px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <StatCard title="إجمالي العهد المنصرفة" value={formatCurrency(stats.totalCustody)} icon={Wallet} colorClass="bg-blue-500" />
          <StatCard title="إجمالي المصاريف" value={formatCurrency(stats.totalExpenses)} icon={TrendingUp} colorClass="bg-orange-500" />
          <StatCard title="إجمالي النقدية الموردة" value={formatCurrency(stats.totalCash)} icon={Wallet} colorClass="bg-green-500" />
           <StatCard title="صافي رصيد الشركة" value={formatCurrency(Math.abs(stats.netTotal))} subValue={stats.netTotal > 0 ? "للشركة (فائض)" : "على الشركة (عجز)"} icon={AlertCircle} colorClass={stats.netTotal >= 0 ? "bg-indigo-500" : "bg-red-500"} />
        </div>
        <TransactionTable 
          transactions={processedTransactions}
          onDelete={handleDeleteTransaction}
          onEdit={handleEditTransaction}
          onCashUpdate={handleInlineCashUpdate}
          onQuickAdd={handleSaveTransaction}
          onSettlementDateUpdate={handleInlineSettlementDateUpdate}
        />
      </main>

      {isFormOpen && (
        <TransactionForm
          initialData={editingTransaction}
          onSave={handleSaveTransaction}
          onClose={() => { setIsFormOpen(false); setEditingTransaction(null); }}
        />
      )}

      {isCodeViewOpen && (
        <SourceCodeViewer onClose={() => setIsCodeViewOpen(false)} />
      )}
    </div>
  );
}

export default App;`
};

export const SourceCodeViewer: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [activeFile, setActiveFile] = useState('App.tsx');
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(FILE_CONTENTS[activeFile as keyof typeof FILE_CONTENTS]);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 bg-white/95 backdrop-blur-sm z-50 flex items-center justify-center p-8">
      <div className="bg-white border-2 border-slate-200 rounded-2xl shadow-2xl w-full max-w-7xl h-[85vh] flex flex-col overflow-hidden">
        <div className="flex justify-between items-center p-6 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center gap-4">
             <h2 className="text-3xl font-bold text-slate-800">الكود المصدري للتطبيق</h2>
             <div className="flex gap-2">
                {Object.keys(FILE_CONTENTS).map(file => (
                    <button
                        key={file}
                        onClick={() => setActiveFile(file)}
                        className={`px-4 py-2 rounded-lg text-lg font-medium transition-colors ${activeFile === file ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-700 hover:bg-slate-300'}`}
                    >
                        {file}
                    </button>
                ))}
             </div>
          </div>
          <div className="flex gap-3">
            <button 
              onClick={handleCopy}
              className="flex items-center gap-2 px-6 py-3 bg-slate-800 text-white rounded-xl hover:bg-slate-700 transition-colors font-bold text-lg"
            >
              {copied ? <Check className="w-5 h-5" /> : <Copy className="w-5 h-5" />}
              {copied ? 'تم النسخ' : 'نسخ الكود'}
            </button>
            <button onClick={onClose} className="p-3 hover:bg-slate-200 rounded-xl transition-colors">
              <X className="w-8 h-8 text-slate-500" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-auto bg-white p-6 relative" dir="ltr">
          <pre className="text-slate-900 font-mono text-base leading-relaxed whitespace-pre-wrap selection:bg-blue-100 selection:text-blue-900">
            {FILE_CONTENTS[activeFile as keyof typeof FILE_CONTENTS]}
          </pre>
        </div>
      </div>
    </div>
  );
};