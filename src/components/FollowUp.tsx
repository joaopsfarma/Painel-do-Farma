import React, { useState, useMemo } from 'react';
import { FollowUpItem } from '../types';
import { 
  Search, 
  Filter, 
  Clock, 
  AlertCircle, 
  CheckCircle2, 
  Truck, 
  Calendar, 
  Building2, 
  Package,
  ArrowUpRight,
  ArrowDownRight,
  ChevronDown,
  MoreHorizontal,
  FileText,
  AlertTriangle,
  Info
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export const FollowUp: React.FC<{ data: FollowUpItem[] }> = ({ data }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('Todos');
  const [supplierFilter, setSupplierFilter] = useState<string>('Todos');

  const suppliers = useMemo(() => {
    const s = new Set(data.map(item => item.supplier));
    return ['Todos', ...Array.from(s)];
  }, [data]);

  const filteredData = useMemo(() => {
    return data.filter(item => {
      const matchesSearch = 
        item.itemName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.ocNumber.includes(searchTerm) ||
        item.supplier.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesStatus = statusFilter === 'Todos' || item.status === statusFilter;
      const matchesSupplier = supplierFilter === 'Todos' || item.supplier === supplierFilter;

      return matchesSearch && matchesStatus && matchesSupplier;
    });
  }, [data, searchTerm, statusFilter, supplierFilter]);

  const stats = useMemo(() => {
    const total = data.length;
    const delayed = data.filter(i => i.status === 'Atrasado').length;
    const pendingQty = data.reduce((acc, curr) => acc + curr.pendingQty, 0);
    const avgDelay = data.reduce((acc, curr) => acc + curr.delayDays, 0) / (data.filter(i => i.delayDays > 0).length || 1);

    return { total, delayed, pendingQty, avgDelay };
  }, [data]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="bg-blue-100 text-blue-700 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">Gestão de Compras</span>
          </div>
          <h2 className="text-3xl font-black text-slate-900 tracking-tight">Follow Up de Pedidos</h2>
          <p className="text-slate-500 mt-1">Monitoramento de ordens de compra e prazos de entrega.</p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard 
          title="Total de Ordens" 
          value={stats.total} 
          icon={<FileText className="w-5 h-5" />}
          color="blue"
        />
        <StatCard 
          title="Pedidos Atrasados" 
          value={stats.delayed} 
          icon={<AlertTriangle className="w-5 h-5" />}
          color="red"
          highlight={stats.delayed > 0}
        />
        <StatCard 
          title="Qtd Total Pendente" 
          value={stats.pendingQty.toLocaleString()} 
          icon={<Package className="w-5 h-5" />}
          color="amber"
        />
        <StatCard 
          title="Atraso Médio" 
          value={`${stats.avgDelay.toFixed(1)} dias`} 
          icon={<Clock className="w-5 h-5" />}
          color="slate"
        />
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row gap-4">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input 
            type="text"
            placeholder="Buscar por item, OC ou fornecedor..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-sm"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <div className="flex gap-2">
          <select 
            className="px-4 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="Todos">Todos Status</option>
            <option value="No Prazo">No Prazo</option>
            <option value="Atrasado">Atrasado</option>
          </select>
          <select 
            className="px-4 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            value={supplierFilter}
            onChange={(e) => setSupplierFilter(e.target.value)}
          >
            {suppliers.map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/50 border-bottom border-slate-100">
                <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-wider">OC / Fornecedor</th>
                <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-wider">Item</th>
                <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-wider text-center">Datas</th>
                <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-wider text-center">Quantidades</th>
                <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-wider text-center">Status</th>
                <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-wider">Observações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <AnimatePresence mode="popLayout">
                {filteredData.map((item) => (
                  <motion.tr 
                    key={item.id}
                    layout
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="hover:bg-slate-50/50 transition-colors group"
                  >
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="text-sm font-black text-slate-900">#{item.ocNumber}</span>
                        <span className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
                          <Building2 className="w-3 h-3" />
                          {item.supplier}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 max-w-xs">
                      <div className="flex flex-col">
                        <span className="text-sm font-bold text-slate-800 line-clamp-1">{item.itemName}</span>
                        <span className="text-[10px] font-medium text-slate-400">Cód: {item.itemCode}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col items-center gap-1">
                        <div className="flex items-center gap-2 text-[10px] font-bold text-slate-500">
                          <Calendar className="w-3 h-3" />
                          Criado: {item.creationDate}
                        </div>
                        <div className="flex items-center gap-2 text-[10px] font-black text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                          <Truck className="w-3 h-3" />
                          Entrega: {item.deliveryDate}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col items-center">
                        <span className="text-sm font-black text-slate-900">{item.pendingQty}</span>
                        <span className="text-[10px] font-bold text-slate-400 uppercase">de {item.totalQty}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col items-center gap-1">
                        <StatusBadge status={item.status} />
                        {item.delayDays > 0 && (
                          <span className="text-[10px] font-bold text-red-600">
                            {item.delayDays}d de atraso
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-start gap-2 max-w-sm">
                        <Info className="w-3 h-3 text-slate-300 mt-0.5 shrink-0" />
                        <p className="text-[11px] text-slate-500 leading-relaxed italic">
                          {item.observations === '0' ? 'Sem observações registradas.' : item.observations}
                        </p>
                      </div>
                    </td>
                  </motion.tr>
                ))}
              </AnimatePresence>
            </tbody>
          </table>
          {filteredData.length === 0 && (
            <div className="py-20 text-center">
              <div className="bg-slate-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                <Search className="w-8 h-8 text-slate-300" />
              </div>
              <p className="text-slate-400 font-medium">Nenhum pedido encontrado com estes filtros.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const StatusBadge: React.FC<{ status: FollowUpItem['status'] }> = ({ status }) => {
  const configs = {
    'No Prazo': { icon: <Clock className="w-3 h-3" />, color: 'bg-emerald-50 text-emerald-700 border-emerald-100' },
    'Atrasado': { icon: <AlertCircle className="w-3 h-3" />, color: 'bg-rose-50 text-rose-700 border-rose-100' },
    'Entregue': { icon: <CheckCircle2 className="w-3 h-3" />, color: 'bg-blue-50 text-blue-700 border-blue-100' },
  };

  const config = configs[status];

  return (
    <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full border text-[10px] font-black uppercase tracking-wider ${config.color}`}>
      {config.icon}
      {status}
    </div>
  );
};

const StatCard: React.FC<{ title: string; value: string | number; icon: React.ReactNode; color: string; highlight?: boolean }> = ({ 
  title, value, icon, color, highlight 
}) => {
  return (
    <div className={`bg-white p-5 rounded-3xl border transition-all ${highlight ? 'border-red-200 shadow-lg shadow-red-50' : 'border-slate-200 shadow-sm'}`}>
      <div className="flex items-center justify-between mb-4">
        <div className={`p-2.5 rounded-xl bg-slate-50 text-slate-600`}>
          {icon}
        </div>
        {highlight && (
          <div className="animate-pulse flex items-center gap-1 text-[10px] font-black text-red-600 bg-red-50 px-2 py-1 rounded-full">
            Ação Necessária
          </div>
        )}
      </div>
      <div>
        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">{title}</p>
        <p className={`text-2xl font-black ${highlight ? 'text-red-600' : 'text-slate-900'}`}>{value}</p>
      </div>
    </div>
  );
};
