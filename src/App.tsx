/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { MOCK_INVENTORY } from './mockData';
import { processInventory } from './logic';
import { InventoryTable } from './components/InventoryTable';
import { TransferRequest } from './components/TransferRequest';
import { VBACodeDisplay } from './components/VBACodeDisplay';
import { CsvUploader } from './components/CsvUploader';
import { ValidityUploader } from './components/ValidityUploader';
import { LayoutDashboard, FileSpreadsheet, Code, Pill, Database, Filter, AlertCircle, PieChart, Download, ListTodo, Activity, ClipboardList, Menu, X, ChevronRight, Clock } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Dashboard } from './components/Dashboard';
import { FollowUp } from './components/FollowUp';
import { FollowUpUploader } from './components/FollowUpUploader';
import { Product, UnitType, ProductCategory, AlertStatus, FollowUpItem } from './types';
import { MOCK_FOLLOW_UP } from './data/mockFollowUp';
import { DispensaryAnalysis } from './components/DispensaryAnalysis';
import { AnalysePendencies } from './components/AnalysePendencies';
import { DashboardPrevisibilidade } from './components/DashboardPrevisibilidade';
import { DashboardEquivalencia } from './components/DashboardEquivalencia';
import { DispensaryProject } from './components/DispensaryProject';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

function App() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'analytics' | 'transfer' | 'vba' | 'import' | 'followup' | 'dispensary' | 'genesis' | 'previsibilidade' | 'equivalencia' | 'dispensaryProject'>('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [inventoryData, setInventoryData] = useState<Product[]>(MOCK_INVENTORY);
  const [followUpData, setFollowUpData] = useState<FollowUpItem[]>(MOCK_FOLLOW_UP);
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory | 'Todos'>('Todos');
  const [selectedStatus, setSelectedStatus] = useState<AlertStatus | 'Todos'>('Todos');
  
  const processedData = useMemo(() => processInventory(inventoryData), [inventoryData]);
  
  // Filter out 501 for display, and filter by category and status
  const displayData = useMemo(() => {
    return processedData.filter(p => {
      const isNot501 = p.unit !== '501';
      const matchesCategory = selectedCategory === 'Todos' || p.category === selectedCategory;
      const matchesStatus = selectedStatus === 'Todos' || p.status === selectedStatus;
      return isNot501 && matchesCategory && matchesStatus;
    });
  }, [processedData, selectedCategory, selectedStatus]);

  const handleDataLoaded = (newData: Product[]) => {
    // Replace entire inventory with new data (since it contains units)
    setInventoryData(newData);
    // Don't switch tab immediately, let user import validity if they want
  };

  const handleValidityLoaded = (validityMap: Record<string, { date: string, batch: string }>) => {
    setInventoryData(prev => prev.map(item => {
      if (validityMap[item.id]) {
        return { 
          ...item, 
          expiryDate: validityMap[item.id].date,
          batch: validityMap[item.id].batch
        };
      }
      return item;
    }));
  };

  const handleFollowUpLoaded = (data: FollowUpItem[]) => {
    setFollowUpData(data);
  };

  const handleUpdateStock = (id: string, unit: string, newStock: number) => {
    setInventoryData(prev => prev.map(item => {
      if (item.id === id && item.unit === unit) {
        return { ...item, physicalStock: newStock };
      }
      return item;
    }));
  };

  const handleResetData = () => {
    setInventoryData(MOCK_INVENTORY);
  };

  const stats = {
    total: displayData.length,
    critical: displayData.filter(p => p.status === 'URGENTE!').length,
    warning: displayData.filter(p => p.status === 'VERIFICAR INVENTÁRIO').length,
    order: displayData.filter(p => p.status === 'PEDIR AO RECEBIMENTO').length,
    expiry: displayData.filter(p => p.status === 'REMANEJAR (VALIDADE)').length,
  };

  const exportToPDF = () => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.width;
    
    // --- Header ---
    doc.setFillColor(5, 150, 105); // Emerald-600
    doc.rect(0, 0, pageWidth, 24, 'F');
    
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('Logística Farmacêutica', 14, 10);
    
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text('Relatório Geral de Estoque e Indicadores', 14, 16);
    doc.text(`Gerado em: ${new Date().toLocaleString('pt-BR')}`, 14, 21);

    // --- Summary Cards (Mini Dashboard) ---
    const startY = 32;
    const cardWidth = 42;
    const cardHeight = 24;
    const gap = 5;
    const margin = 14;

    // Helper to draw card
    const drawCard = (x: number, title: string, value: number, color: [number, number, number]) => {
      // Card Background (Light)
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(226, 232, 240); // Slate-200
      doc.roundedRect(x, startY, cardWidth, cardHeight, 2, 2, 'FD');
      
      // Left Accent Border
      doc.setFillColor(...color);
      doc.roundedRect(x, startY, 2, cardHeight, 2, 2, 'F');
      // Fix left corners being round by overdrawing
      doc.rect(x+1, startY, 1, cardHeight, 'F'); 

      // Title
      doc.setTextColor(100, 116, 139); // Slate-500
      doc.setFontSize(7);
      doc.text(title, x + 6, startY + 8);

      // Value
      doc.setTextColor(...color);
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text(value.toString(), x + 6, startY + 18);
    };

    drawCard(margin, 'URGENTE (Ruptura)', stats.critical, [234, 88, 12]); // Orange-600
    drawCard(margin + cardWidth + gap, 'DIVERGÊNCIA', stats.warning, [220, 38, 38]); // Red-600
    drawCard(margin + (cardWidth + gap) * 2, 'REPOSIÇÃO', stats.order, [37, 99, 235]); // Blue-600
    drawCard(margin + (cardWidth + gap) * 3, 'VALIDADE', stats.expiry, [202, 138, 4]); // Yellow-600

    // --- Table ---
    const tableData = displayData.map(item => [
      item.name,
      item.category,
      item.systemStock,
      item.dailyConsumption.toFixed(1),
      item.coverageDays > 900 ? '∞' : item.coverageDays.toFixed(1),
      new Date(item.expiryDate).toLocaleDateString('pt-BR'),
      item.status
    ]);

    autoTable(doc, {
      startY: startY + cardHeight + 10,
      head: [['Produto', 'Categoria', 'Sistema', 'CDM', 'Cobertura', 'Validade', 'Status']],
      body: tableData,
      theme: 'grid',
      styles: { 
        fontSize: 7, 
        cellPadding: 2,
        valign: 'middle'
      },
      headStyles: { 
        fillColor: [241, 245, 249], // Slate-100
        textColor: [71, 85, 105], // Slate-600
        fontSize: 7, 
        fontStyle: 'bold',
        lineWidth: 0.1,
        lineColor: [226, 232, 240] // Slate-200
      },
      columnStyles: {
        0: { cellWidth: 50, fontStyle: 'bold', textColor: [30, 41, 59] }, // Produto
        1: { cellWidth: 20 },
        2: { cellWidth: 15, halign: 'right' }, // Sistema
        3: { cellWidth: 15, halign: 'right' }, // CDM
        4: { cellWidth: 15, halign: 'right' }, // Cobertura
        5: { cellWidth: 20, halign: 'right' }, // Validade
        6: { cellWidth: 'auto', fontStyle: 'bold' } // Status
      },
      didParseCell: function(data) {
        if (data.section === 'body' && data.column.index === 6) {
          const status = data.cell.raw as string;
          if (status === 'VERIFICAR INVENTÁRIO') {
            data.cell.styles.textColor = [220, 38, 38]; // Red
          } else if (status === 'URGENTE!') {
            data.cell.styles.textColor = [234, 88, 12]; // Orange
          } else if (status === 'REMANEJAR (VALIDADE)') {
            data.cell.styles.textColor = [202, 138, 4]; // Yellow
          } else if (status === 'PEDIR AO RECEBIMENTO') {
            data.cell.styles.textColor = [37, 99, 235]; // Blue
          } else {
            data.cell.styles.textColor = [22, 163, 74]; // Green
          }
        }
      }
    });

    doc.save('relatorio-estoque-visual.pdf');
  };

  const navItems = [
    { id: 'dispensaryProject', label: 'Projeto Dispensário', icon: <ClipboardList className="w-5 h-5" />, classes: { activeBg: 'bg-emerald-50', activeText: 'text-emerald-700', activeBorder: 'border-emerald-100', iconActive: 'text-emerald-600', badgeBg: 'bg-emerald-200', badgeText: 'text-emerald-800' } },
    { id: 'dashboard', label: 'Lista Geral', icon: <LayoutDashboard className="w-5 h-5" />, classes: { activeBg: 'bg-emerald-50', activeText: 'text-emerald-700', activeBorder: 'border-emerald-100', iconActive: 'text-emerald-600', badgeBg: 'bg-emerald-200', badgeText: 'text-emerald-800' } },
    { id: 'analytics', label: 'Insights do Farma', icon: <PieChart className="w-5 h-5" />, classes: { activeBg: 'bg-purple-50', activeText: 'text-purple-700', activeBorder: 'border-purple-100', iconActive: 'text-purple-600', badgeBg: 'bg-purple-200', badgeText: 'text-purple-800' } },
    { id: 'dispensary', label: 'Análise Dispensários', icon: <Activity className="w-5 h-5" />, classes: { activeBg: 'bg-indigo-50', activeText: 'text-indigo-700', activeBorder: 'border-indigo-100', iconActive: 'text-indigo-600', badgeBg: 'bg-indigo-200', badgeText: 'text-indigo-800' } },
    { id: 'transfer', label: 'Requisição', icon: <FileSpreadsheet className="w-5 h-5" />, badge: stats.order, classes: { activeBg: 'bg-indigo-50', activeText: 'text-indigo-700', activeBorder: 'border-indigo-100', iconActive: 'text-indigo-600', badgeBg: 'bg-indigo-200', badgeText: 'text-indigo-800' } },
    { id: 'followup', label: 'Follow Up', icon: <ListTodo className="w-5 h-5" />, classes: { activeBg: 'bg-blue-50', activeText: 'text-blue-700', activeBorder: 'border-blue-100', iconActive: 'text-blue-600', badgeBg: 'bg-blue-200', badgeText: 'text-blue-800' } },
    { id: 'genesis', label: 'Projeto Genesis', icon: <FileSpreadsheet className="w-5 h-5" />, classes: { activeBg: 'bg-cyan-50', activeText: 'text-cyan-700', activeBorder: 'border-cyan-100', iconActive: 'text-cyan-600', badgeBg: 'bg-cyan-200', badgeText: 'text-cyan-800' } },
    { id: 'previsibilidade', label: 'Previsibilidade', icon: <AlertCircle className="w-5 h-5" />, classes: { activeBg: 'bg-rose-50', activeText: 'text-rose-700', activeBorder: 'border-rose-100', iconActive: 'text-rose-600', badgeBg: 'bg-rose-200', badgeText: 'text-rose-800' } },
    { id: 'equivalencia', label: 'Equivalência', icon: <Database className="w-5 h-5" />, classes: { activeBg: 'bg-teal-50', activeText: 'text-teal-700', activeBorder: 'border-teal-100', iconActive: 'text-teal-600', badgeBg: 'bg-teal-200', badgeText: 'text-teal-800' } },
    { id: 'import', label: 'Importar CSV', icon: <Database className="w-5 h-5" />, classes: { activeBg: 'bg-blue-50', activeText: 'text-blue-700', activeBorder: 'border-blue-100', iconActive: 'text-blue-600', badgeBg: 'bg-blue-200', badgeText: 'text-blue-800' } },
    { id: 'vba', label: 'Macro VBA', icon: <Code className="w-5 h-5" />, classes: { activeBg: 'bg-slate-100', activeText: 'text-slate-900', activeBorder: 'border-slate-200', iconActive: 'text-slate-800', badgeBg: 'bg-slate-200', badgeText: 'text-slate-800' } },
  ] as const;

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 flex flex-col md:flex-row">
      
      {/* Mobile Header */}
      <div className="md:hidden bg-white border-b border-slate-200 p-4 flex items-center justify-between sticky top-0 z-30 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="bg-emerald-600 p-2 rounded-xl shadow-sm">
            <Pill className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 leading-tight">Logística Farma</h1>
          </div>
        </div>
        <button 
          onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          className="p-2 bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-200 transition-colors"
        >
          {isSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Sidebar Overlay (Mobile) */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 bg-slate-900/50 z-40 md:hidden backdrop-blur-sm"
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <aside 
        className={`
          fixed md:sticky top-0 left-0 h-screen bg-white border-r border-slate-200 z-50
          w-72 flex-shrink-0 flex flex-col transition-transform duration-300 ease-in-out shadow-xl md:shadow-none
          ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
        `}
      >
        <div className="p-6 border-b border-slate-100 hidden md:block">
          <div className="flex items-center gap-3">
            <div className="bg-gradient-to-br from-emerald-500 to-emerald-700 p-2.5 rounded-xl shadow-md shadow-emerald-200">
              <Pill className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 leading-tight">Logística Farma</h1>
              <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mt-1">Gestão Inteligente</p>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-6 px-4 custom-scrollbar">
          <div className="space-y-1">
            <p className="px-4 text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3">Menu Principal</p>
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id as any);
                    setIsSidebarOpen(false);
                  }}
                  className={`
                    w-full flex items-center justify-between px-4 py-3 rounded-2xl text-sm font-medium transition-all group relative overflow-hidden
                    ${isActive 
                      ? `${item.classes.activeBg} ${item.classes.activeText} shadow-sm border ${item.classes.activeBorder}` 
                      : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50 border border-transparent'}
                  `}
                >
                  <div className="flex items-center gap-3 relative z-10">
                    <div className={`
                      transition-colors
                      ${isActive ? item.classes.iconActive : 'text-slate-400 group-hover:text-slate-600'}
                    `}>
                      {item.icon}
                    </div>
                    {item.label}
                  </div>
                  
                  {isActive && (
                    <motion.div 
                      layoutId="sidebar-active" 
                      className={`absolute inset-0 ${item.classes.activeBg} opacity-50 pointer-events-none`}
                      initial={false}
                      transition={{ type: "spring", stiffness: 300, damping: 30 }}
                    />
                  )}

                  <div className="flex items-center gap-2 relative z-10">
                    {'badge' in item && item.badge ? (
                      <span className={`
                        px-2 py-0.5 rounded-full text-[10px] font-bold
                        ${isActive ? `${item.classes.badgeBg} ${item.classes.badgeText}` : 'bg-slate-200 text-slate-600'}
                      `}>
                        {item.badge}
                      </span>
                    ) : null}
                    {isActive && <ChevronRight className="w-4 h-4 opacity-50" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
        
        <div className="p-4 border-t border-slate-100">
           <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-center">
             <p className="text-xs text-slate-500 font-medium">Sistema Atualizado</p>
             <p className="text-[10px] text-slate-400 mt-1">v2.0.0 • Hoje</p>
           </div>
        </div>
      </aside>

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 md:py-10">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="w-full"
          >
        {activeTab === 'dispensaryProject' && (
          <div className="max-w-7xl mx-auto">
             <DispensaryProject />
          </div>
        )}

        {activeTab === 'dashboard' && (
          <div className="space-y-8">
            {/* Header Section com Título e Filtros */}
            <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-6">
              <div>
                <h2 className="text-3xl font-black text-slate-900 tracking-tight mb-2">Visão Geral</h2>
                <p className="text-slate-500 text-sm">Acompanhe e gerencie o estoque da farmácia em tempo real.</p>
              </div>

              {/* Filters */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 bg-white p-2 rounded-2xl border border-slate-200 shadow-sm w-full xl:w-auto">
                {/* Category Filter */}
                <div className="flex items-center gap-1 overflow-x-auto pb-2 sm:pb-0 w-full sm:w-auto hide-scrollbar">
                  <div className="flex items-center justify-center p-2 bg-slate-50 rounded-xl mr-2">
                     <Filter className="w-4 h-4 text-slate-400" />
                  </div>
                  {(['Todos', 'Medicamento', 'Material', 'Portaria 344'] as const).map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all whitespace-nowrap ${
                        selectedCategory === cat
                          ? 'bg-emerald-500 text-white shadow-md shadow-emerald-200'
                          : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="hidden sm:block w-px h-8 bg-slate-200 mx-2"></div>

                {/* Status Filter */}
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <div className="flex items-center justify-center p-2 bg-slate-50 rounded-xl">
                     <AlertCircle className="w-4 h-4 text-slate-400" />
                  </div>
                  <select
                    value={selectedStatus}
                    onChange={(e) => setSelectedStatus(e.target.value as AlertStatus | 'Todos')}
                    className="flex-1 sm:w-48 px-4 py-2 rounded-xl text-sm font-semibold bg-slate-50 text-slate-700 border-none hover:bg-slate-100 focus:ring-2 focus:ring-emerald-500 transition-colors cursor-pointer outline-none"
                  >
                    <option value="Todos">Todos os Status</option>
                    <option value="OK">Estoque Normal (OK)</option>
                    <option value="VERIFICAR INVENTÁRIO">Verificar Inventário</option>
                    <option value="URGENTE!">Ruptura (Urgente!)</option>
                    <option value="REMANEJAR (VALIDADE)">Alerta de Validade</option>
                    <option value="PEDIR AO RECEBIMENTO">Abaixo do Mínimo</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Stats Grid Modernized */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              <motion.div whileHover={{ y: -4 }} className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:scale-110 transition-transform duration-500">
                  <AlertCircle className="w-16 h-16 text-orange-600" />
                </div>
                <div className="relative z-10">
                  <div className="p-3 bg-orange-50 w-fit rounded-2xl mb-4">
                    <AlertCircle className="w-6 h-6 text-orange-600" />
                  </div>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Ruptura Urgente</p>
                  <p className="text-4xl font-black text-slate-900">{stats.critical}</p>
                  <p className="text-xs text-slate-500 mt-2 font-medium">Cobertura ≤ 3 dias e sem estoque</p>
                </div>
                <div className="absolute bottom-0 left-0 w-full h-1 bg-orange-500/20">
                  <div className="h-full bg-orange-500 rounded-full" style={{ width: `${Math.min((stats.critical / stats.total) * 100, 100)}%` }} />
                </div>
              </motion.div>

              <motion.div whileHover={{ y: -4 }} className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:scale-110 transition-transform duration-500">
                  <Activity className="w-16 h-16 text-red-600" />
                </div>
                <div className="relative z-10">
                  <div className="p-3 bg-red-50 w-fit rounded-2xl mb-4">
                    <Activity className="w-6 h-6 text-red-600" />
                  </div>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Divergência</p>
                  <p className="text-4xl font-black text-slate-900">{stats.warning}</p>
                  <p className="text-xs text-slate-500 mt-2 font-medium">Físico ≠ Sistema</p>
                </div>
                <div className="absolute bottom-0 left-0 w-full h-1 bg-red-500/20">
                  <div className="h-full bg-red-500 rounded-full" style={{ width: `${Math.min((stats.warning / stats.total) * 100, 100)}%` }} />
                </div>
              </motion.div>

              <motion.div whileHover={{ y: -4 }} className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:scale-110 transition-transform duration-500">
                  <FileSpreadsheet className="w-16 h-16 text-blue-600" />
                </div>
                <div className="relative z-10">
                  <div className="p-3 bg-blue-50 w-fit rounded-2xl mb-4">
                    <FileSpreadsheet className="w-6 h-6 text-blue-600" />
                  </div>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Para Reposição</p>
                  <p className="text-4xl font-black text-slate-900">{stats.order}</p>
                  <p className="text-xs text-slate-500 mt-2 font-medium">Cobertura ≤ 7 dias</p>
                </div>
                <div className="absolute bottom-0 left-0 w-full h-1 bg-blue-500/20">
                  <div className="h-full bg-blue-500 rounded-full" style={{ width: `${Math.min((stats.order / stats.total) * 100, 100)}%` }} />
                </div>
              </motion.div>

              <motion.div whileHover={{ y: -4 }} className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:scale-110 transition-transform duration-500">
                  <Clock className="w-16 h-16 text-yellow-600" />
                </div>
                <div className="relative z-10">
                  <div className="p-3 bg-yellow-50 w-fit rounded-2xl mb-4">
                    <Clock className="w-6 h-6 text-yellow-600" />
                  </div>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Risco Validade</p>
                  <p className="text-4xl font-black text-slate-900">{stats.expiry}</p>
                  <p className="text-xs text-slate-500 mt-2 font-medium">Vence em &lt;90 dias</p>
                </div>
                <div className="absolute bottom-0 left-0 w-full h-1 bg-yellow-500/20">
                  <div className="h-full bg-yellow-500 rounded-full" style={{ width: `${Math.min((stats.expiry / stats.total) * 100, 100)}%` }} />
                </div>
              </motion.div>
            </div>

            {/* Main Table Area */}
            <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    Lista de Itens
                    {selectedCategory !== 'Todos' && <span className="text-emerald-600 ml-2 text-sm bg-emerald-50 px-2 py-1 rounded-lg">{selectedCategory}</span>}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">Exibindo {displayData.length} itens correspondentes aos filtros.</p>
                </div>
                <div className="flex items-center gap-3 w-full sm:w-auto">
                  {inventoryData !== MOCK_INVENTORY && (
                    <button 
                      onClick={handleResetData}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors bg-slate-50 hover:bg-slate-100 px-4 py-2 rounded-xl"
                    >
                      Restaurar Dados Teste
                    </button>
                  )}
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={exportToPDF}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl transition-colors font-semibold shadow-md text-sm"
                  >
                    <Download className="w-4 h-4" />
                    Exportar PDF
                  </motion.button>
                </div>
              </div>
              <InventoryTable products={displayData} onUpdateStock={handleUpdateStock} />
            </div>
          </div>
        )}

        {activeTab === 'analytics' && (
          <div className="max-w-6xl mx-auto">
             <Dashboard data={displayData} />
          </div>
        )}

        {activeTab === 'dispensary' && (
          <div className="max-w-6xl mx-auto">
             <DispensaryAnalysis />
          </div>
        )}

        {activeTab === 'followup' && (
          <div className="max-w-6xl mx-auto">
            <FollowUp data={followUpData} />
          </div>
        )}

        {activeTab === 'genesis' && (
          <div className="max-w-6xl mx-auto">
            <AnalysePendencies />
          </div>
        )}

        {activeTab === 'previsibilidade' && (
          <div className="max-w-6xl mx-auto">
            <DashboardPrevisibilidade />
          </div>
        )}

        {activeTab === 'equivalencia' && (
          <div className="max-w-6xl mx-auto">
            <DashboardEquivalencia />
          </div>
        )}

        {activeTab === 'transfer' && (
          <div className="max-w-full mx-auto">
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm mb-6">
              <h2 className="text-xl font-bold text-slate-900 mb-2">Requisição Interna de Transferência</h2>
              <p className="text-slate-500 text-sm">
                Geração automática de sugestão de pedido com base na cobertura de estoque e disponibilidade no estoque central (CSV).
                Utiliza a mesma lógica da Macro VBA (padrão 7 dias), com opção de ajuste.
              </p>
            </div>
            <TransferRequest products={displayData} />
          </div>
        )}

        {activeTab === 'import' && (
          <div className="max-w-4xl mx-auto space-y-8">
            <div>
              <h2 className="text-xl font-bold text-slate-900 mb-6">1. Importação de Consumo e Estoque</h2>
              <CsvUploader onDataLoaded={handleDataLoaded} />
            </div>

            <div>
              <h2 className="text-xl font-bold text-slate-900 mb-6">2. Importação de Validades (Opcional)</h2>
              <ValidityUploader onValidityLoaded={handleValidityLoaded} />
            </div>

            <div>
              <h2 className="text-xl font-bold text-slate-900 mb-6">3. Importação de Follow Up</h2>
              <FollowUpUploader onDataLoaded={handleFollowUpLoaded} />
            </div>
            
            <div className="bg-slate-100 p-6 rounded-xl mt-6">
              <h3 className="font-semibold text-slate-800 mb-2">Instruções</h3>
              <ul className="list-disc list-inside text-sm text-slate-600 space-y-2">
                <li><strong>Passo 1:</strong> Importe o arquivo de Consumo Diário (CSV padrão).</li>
                <li><strong>Passo 2:</strong> Importe o arquivo de Relatório de Validades (CSV complexo).</li>
                <li><strong>Passo 3:</strong> Importe o arquivo de Follow Up para monitorar pedidos.</li>
                <li>O sistema irá cruzar os dados pelo <strong>ID do produto</strong>.</li>
                <li>Será considerada a data de validade <strong>mais próxima</strong> (FEFO).</li>
              </ul>
            </div>
          </div>
        )}

        {activeTab === 'vba' && (
          <div className="max-w-4xl mx-auto">
            <VBACodeDisplay />
          </div>
        )}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}

export default App;

