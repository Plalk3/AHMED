import React, { useState, useMemo } from 'react';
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
        <div className={`px-2 py-2 rounded-lg border text-center text-lg flex flex-col items-center justify-center min-w-[100px] ${colorClass}`}>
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
                  <tr className={`${rowClass} ${isNewDay ? '!border-t-2 !border-slate-900' : ''}`}>
                    <td className="px-3 py-4 text-slate-500 font-medium bg-slate-50/50">{getArabicDayName(t.date)}</td>
                    <td className="px-3 py-4 whitespace-nowrap font-medium">{formatDate(t.date)}</td>
                    <td className={`px-3 py-4 font-bold ${driverColorClass}`}>{t.driverName}</td>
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
                               <div className="flex flex-col items-center"><span className="text-sm text-slate-400 mb-1">المتبقي</span><span className={`text-2xl font-bold ${difference < 0 ? 'text-red-400' : 'text-green-400'}`}>{formatCurrency(difference)}</span></div>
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
               <td className="px-2 py-2 bg-blue-50/30"><input type="number" placeholder="العهدة" value={newRow.custodyAmount} onChange={e => updateNewRow('custodyAmount', e.target.value)} onKeyDown={handleKeyDown} className={`${inputStyle} text-blue-700 font-bold`} /></td>
               <td className="px-1 py-2"><input type="number" placeholder="كارتة" value={newRow.expenses.roadTolls} onChange={e => updateNewExpense('roadTolls', e.target.value)} onKeyDown={handleKeyDown} className={`${inputStyle} text-center`} /></td>
               <td className="px-1 py-2"><input type="number" placeholder="ميزان" value={newRow.expenses.scale} onChange={e => updateNewExpense('scale', e.target.value)} onKeyDown={handleKeyDown} className={`${inputStyle} text-center`} /></td>
               <td className="px-1 py-2"><input type="number" placeholder="سولار" value={newRow.expenses.fuel} onChange={e => updateNewExpense('fuel', e.target.value)} onKeyDown={handleKeyDown} className={`${inputStyle} text-center`} /></td>
               <td className="px-1 py-2"><input type="number" placeholder="اكرامية" value={newRow.expenses.tips} onChange={e => updateNewExpense('tips', e.target.value)} onKeyDown={handleKeyDown} className={`${inputStyle} text-center`} /></td>
               <td className="px-1 py-2"><input type="number" placeholder="مصالحة" value={newRow.expenses.trafficFines} onChange={e => updateNewExpense('trafficFines', e.target.value)} onKeyDown={handleKeyDown} className={`${inputStyle} text-center`} /></td>
               <td className="px-1 py-2"><input type="number" placeholder="صيانة" value={newRow.expenses.maintenance} onChange={e => updateNewExpense('maintenance', e.target.value)} onKeyDown={handleKeyDown} className={`${inputStyle} text-center`} /></td>
               <td className="px-3 py-4 font-bold text-slate-900 text-center text-2xl">{liveCalculations.totalExpenses > 0 ? formatCurrency(liveCalculations.totalExpenses) : '-'}</td>
               <td className="px-2 py-2 bg-green-50/30"><input type="number" placeholder="نقدي" value={newRow.cashRepayment} onChange={e => updateNewRow('cashRepayment', e.target.value)} onKeyDown={handleKeyDown} className={`${inputStyle} text-center text-green-700 font-bold border-green-300`} /></td>
               <td className="px-2 py-2 text-center text-slate-300">-</td>
               <td className="px-3 py-4">
                 <div className={`px-2 py-2 rounded-lg border text-center text-lg flex flex-col items-center justify-center min-w-[100px] ${liveCalculations.netBalance > 0 ? 'bg-yellow-100 text-yellow-900 font-bold border-yellow-300' : liveCalculations.netBalance < 0 ? 'bg-red-100 text-red-900 font-bold border-red-300' : 'bg-green-100 text-green-900 font-bold border-green-300'}`}>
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

export default TransactionTable;