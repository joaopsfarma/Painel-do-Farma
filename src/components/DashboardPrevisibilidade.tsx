import React, { useState, useCallback, useMemo } from 'react';
import { useDropzone } from 'react-dropzone';
import Papa from 'papaparse';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AlertTriangle, CheckCircle, UploadCloud, Search, Filter, Package, AlertOctagon, FileText, XCircle, ChevronDown, ChevronUp, Download, RefreshCw, Database } from 'lucide-react';
import { DEFAULT_EQUIVALENCES, EquivalenceItem } from '../data/equivalences';

export interface LoteData {
  lote: string;
  validade: string;
  quantidade: number;
}

export interface PredictabilityData {
  Produto_ID: string;
  Produto_Nome: string;
  Estoque_Atual: number;
  Total_Solicitado: number;
  Saldo_Projetado: number;
  Status: 'Ruptura Predita' | 'Suficiente' | 'Falta, mas com Substituto';
  Solicitacoes: { id: string; data: string; qt: number }[];
  Lotes: LoteData[];
  Sugestao_Substituicao?: { nome: string; saldo: number };
}

export const DashboardPrevisibilidade: React.FC = () => {
  const [data, setData] = useState<PredictabilityData[]>([]);
  const [equivalences, setEquivalences] = useState<EquivalenceItem[]>(DEFAULT_EQUIVALENCES);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [showOnlyRupture, setShowOnlyRupture] = useState(false);
  const [filesLoaded, setFilesLoaded] = useState<{demandas: boolean, itens: boolean, estoque: boolean, equivalencias: boolean}>({
    demandas: false,
    itens: false,
    estoque: false,
    equivalencias: false
  });

  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());

  const toggleRow = (id: string) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(id)) {
      newExpanded.delete(id);
    } else {
      newExpanded.add(id);
    }
    setExpandedRows(newExpanded);
  };

  const toggleSelectItem = (id: string) => {
    const newSelected = new Set(selectedItems);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedItems(newSelected);
  };

  const toggleSelectAll = () => {
    if (selectedItems.size === filteredData.length) {
      setSelectedItems(new Set());
    } else {
      setSelectedItems(new Set(filteredData.map(item => item.Produto_ID)));
    }
  };

  const parseCSV = (file: File): Promise<string[][]> => {
    return new Promise((resolve, reject) => {
      Papa.parse(file, {
        header: false,
        skipEmptyLines: true,
        complete: (results) => resolve(results.data as string[][]),
        error: reject
      });
    });
  };

  const findValueNearIndex = (row: string[], index: number, validator: (val: string) => boolean): string => {
    if (row[index] && validator(row[index])) return row[index];
    for (let offset = 1; offset <= 3; offset++) {
      if (row[index + offset] && validator(row[index + offset])) return row[index + offset];
      if (row[index - offset] && validator(row[index - offset])) return row[index - offset];
    }
    return '';
  };

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    setLoading(true);
    setError(null);
    
    try {
      let fileDemandas: { data: string[][], headerRow: number } | null = null;
      let fileItens: { data: string[][], headerRow: number } | null = null;
      let fileEstoque: { data: string[][], headerRow: number } | null = null;
      let fileEquivalencias: { data: string[][], headerRow: number } | null = null;

      for (const file of acceptedFiles) {
        const csvData = await parseCSV(file);
        const contentStr = csvData.slice(0, 20).map(row => row.join(' ')).join(' ');
        const contentLower = contentStr.toLowerCase();
        const normalize = (str: string) => str.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        const contentNorm = normalize(contentLower);

        let headerRow = -1;

        if (contentStr.includes('Sugestao_Substituicao') || contentStr.includes('Codigo_Sugestao')) {
          headerRow = csvData.findIndex(row => {
            const r = row.join(' ').toLowerCase();
            return r.includes('sugestao') && r.includes('codigo');
          });
          fileEquivalencias = { data: csvData, headerRow: Math.max(0, headerRow) };
        } else if ((contentStr.includes('Situa') && contentStr.includes('Tp Solicita')) || 
            (contentNorm.includes('situa') && contentNorm.includes('solicita') && !contentNorm.includes('qt. solicitada') && !contentNorm.includes('qtd solicitada'))) {
          headerRow = csvData.findIndex(row => {
            const r = normalize(row.join(' ').toLowerCase());
            return r.includes('solicita') && r.includes('situa');
          });
          fileDemandas = { data: csvData, headerRow: Math.max(0, headerRow) };
        } else if ((contentStr.includes('Atendimento') && contentStr.includes('Qt. Solicitada')) || 
                   (contentNorm.includes('solicita') && (contentNorm.includes('qt. solicitada') || contentNorm.includes('qtd solicitada')))) {
          headerRow = csvData.findIndex(row => {
            const r = normalize(row.join(' ').toLowerCase());
            return (r.includes('solicita') || r.includes('atendimento')) && (r.includes('qt. solicitada') || r.includes('qtd solicitada') || r.includes('qt solicitada'));
          });
          fileItens = { data: csvData, headerRow: Math.max(0, headerRow) };
        } else if ((contentStr.includes('Qtd Atual') || contentStr.includes('Estoque Atual')) && contentStr.includes('Produto') || 
                   (contentNorm.includes('produto') && (contentNorm.includes('qtd atual') || contentNorm.includes('estoque atual')))) {
          headerRow = csvData.findIndex(row => {
            const r = normalize(row.join(' ').toLowerCase());
            return r.includes('produto') && (r.includes('qtd atual') || r.includes('estoque atual'));
          });
          fileEstoque = { data: csvData, headerRow: Math.max(0, headerRow) };
        }
      }

      setFilesLoaded({
        demandas: !!fileDemandas,
        itens: !!fileItens,
        estoque: !!fileEstoque,
        equivalencias: !!fileEquivalencias
      });

      if (fileEquivalencias) {
        const eqHeader = fileEquivalencias.data[fileEquivalencias.headerRow];
        const eqIdIdx = eqHeader.findIndex(c => c.toLowerCase().includes('cod') && c.toLowerCase().includes('prod'));
        const eqNameIdx = eqHeader.findIndex(c => c.toLowerCase().includes('prod') && !c.toLowerCase().includes('cod'));
        const eqStatusIdx = eqHeader.findIndex(c => c.toLowerCase().includes('status'));
        const eqSugIdx = eqHeader.findIndex(c => c.toLowerCase().includes('sugestao'));
        const eqSugIdIdx = eqHeader.findIndex(c => c.toLowerCase().includes('codigo_sugestao') || c.toLowerCase().includes('cod_sug'));

        const newEquivalences: EquivalenceItem[] = [];
        for (let i = fileEquivalencias.headerRow + 1; i < fileEquivalencias.data.length; i++) {
          const row = fileEquivalencias.data[i];
          if (row.length < 2) continue;
          newEquivalences.push({
            id: row[eqIdIdx] || row[0],
            name: row[eqNameIdx] || row[1],
            status: row[eqStatusIdx] || '',
            suggestion: row[eqSugIdx] || '',
            suggestionId: row[eqSugIdIdx] || ''
          });
        }
        if (newEquivalences.length > 0) {
          setEquivalences(newEquivalences);
        }
      }

      if (!fileDemandas || !fileItens || !fileEstoque) {
        const missing = [];
        if (!fileDemandas) missing.push("Relatório de Solicitações (Demandas)");
        if (!fileItens) missing.push("Relatório de Itens da Solicitação");
        if (!fileEstoque) missing.push("Relatório de Posição de Estoque");
        throw new Error(`Arquivos não identificados ou ausentes: ${missing.join(', ')}`);
      }

      // 1. Identificar Solicitações Pendentes
      const pendingSolicitacoesMap = new Map<string, string>(); // id -> data
      const normalize = (str: string) => str.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const demHeaderRow = fileDemandas.data[fileDemandas.headerRow].map(c => c ? normalize(c.trim().toLowerCase()) : '');
      let demSolIdx = demHeaderRow.findIndex(c => c.includes('solicita'));
      if (demSolIdx === -1) demSolIdx = 0; // Fallback
      let demSitIdx = demHeaderRow.findIndex(c => c.includes('situa'));
      if (demSitIdx === -1) demSitIdx = 1; // Fallback
      let demDataIdx = demHeaderRow.findIndex(c => c.includes('data') || c.includes('emissao') || c.includes('criacao') || c.includes('hora'));

      for (let i = fileDemandas.headerRow + 1; i < fileDemandas.data.length; i++) {
        const row = fileDemandas.data[i];
        const sol = findValueNearIndex(row, demSolIdx, val => /^\d+$/.test(val.trim()));
        const sit = findValueNearIndex(row, demSitIdx, val => val.trim().length > 0);
        const dataStr = demDataIdx !== -1 ? findValueNearIndex(row, demDataIdx, val => val.includes('/') || val.includes(':')) : '';
        
        if (sol && sit && normalize(sit.toLowerCase()).includes('pend')) {
          pendingSolicitacoesMap.set(sol.trim(), dataStr || 'Data não informada');
        }
      }

      // 2. Processar Itens das Solicitações Pendentes
      const itensHeaderRow = fileItens.data[fileItens.headerRow].map(c => c ? normalize(c.trim().toLowerCase()) : '');
      let itSolIdx = itensHeaderRow.findIndex(c => c.includes('solicita'));
      if (itSolIdx === -1) itSolIdx = 3; // Fallback based on known structure
      let itProdIdx = itensHeaderRow.findIndex(c => c === 'produto');
      if (itProdIdx === -1) itProdIdx = 6; // Fallback based on known structure
      let itQtIdx = itensHeaderRow.findIndex(c => c.includes('qt. solicitada') || c.includes('qtd solicitada') || c.includes('qt solicitada'));
      if (itQtIdx === -1) itQtIdx = 9; // Fallback based on known structure

      const requestedProducts = new Map<string, { id: string, nome: string, total: number, solicitacoes: { id: string, data: string, qt: number }[] }>();

      // Algoritmo de agrupamento (reduce logic)
      // Iteramos sobre as linhas do arquivo de itens, filtramos pelas solicitações pendentes
      // e somamos as quantidades solicitadas agrupando pelo ID do produto.
      for (let i = fileItens.headerRow + 1; i < fileItens.data.length; i++) {
        const row = fileItens.data[i];
        const sol = findValueNearIndex(row, itSolIdx, val => /^\d+$/.test(val.trim()));
        
        if (sol && pendingSolicitacoesMap.has(sol.trim())) {
          const prodRaw = findValueNearIndex(row, itProdIdx, val => val.includes('-') && /^\d+\s*-/.test(val.trim()));
          const qtRaw = findValueNearIndex(row, itQtIdx, val => /^\d+([.,]\d+)?$/.test(val.replace(/"/g, '').trim()));

          if (prodRaw && qtRaw) {
            const parts = prodRaw.split('-');
            const id = parts[0].trim();
            const nome = parts.slice(1).join('-').trim() || prodRaw;
            
            const qt = parseFloat(qtRaw.replace(/"/g, '').replace(/\./g, '').replace(',', '.'));
            
            if (!isNaN(qt) && id) {
              const existing = requestedProducts.get(id) || { id, nome, total: 0, solicitacoes: [] };
              existing.total += qt;
              existing.solicitacoes.push({ id: sol.trim(), data: pendingSolicitacoesMap.get(sol.trim()) || '', qt });
              requestedProducts.set(id, existing);
            }
          }
        }
      }

      // 3. Processar Posição de Estoque / Conferência de Lotes
      const estHeaderRow = fileEstoque.data[fileEstoque.headerRow].map(c => c ? normalize(c.trim().toLowerCase()) : '');
      const isConferenciaLotes = estHeaderRow.includes('lote') && estHeaderRow.includes('validade');

      const stockMap = new Map<string, { total: number, lotes: LoteData[], nome: string }>();
      let currentProdId = '';
      let currentProdNome = '';

      if (isConferenciaLotes) {
        let estProdIdx = estHeaderRow.findIndex(c => c.includes('produto') || c.includes('descrição') || c.includes('descricao'));
        if (estProdIdx === -1) estProdIdx = 3; // Fallback for Conferencia de Lotes

        for (let i = fileEstoque.headerRow + 1; i < fileEstoque.data.length; i++) {
          const row = fileEstoque.data[i];
          if (!row || row.length === 0) continue;

          let id = '';
          if (row[1] && /^\d+$/.test(row[1].trim())) {
            id = row[1].trim();
            currentProdId = id;
            currentProdNome = row[estProdIdx] || '';
          } else {
            id = currentProdId;
          }

          if (!id) continue;

          const existing = stockMap.get(id) || { total: 0, lotes: [], nome: currentProdNome };

          if (row[1]) {
            const estAtualRaw = row[6] || row[5] || '';
            existing.total = parseInt(estAtualRaw.replace(/"/g, '').replace(/\./g, '').replace(',', '.'), 10) || 0;
          }

          const lote = row[8] || row[7] || '';
          const validade = row[10] || row[9] || '';
          const qtLoteRaw = row[18] || row[17] || '';
          const qtLote = parseInt(qtLoteRaw.replace(/"/g, '').replace(/\./g, '').replace(',', '.'), 10) || 0;

          if (lote && validade && validade.includes('/')) {
            existing.lotes.push({ lote: lote.trim(), validade: validade.trim(), quantidade: qtLote });
          }

          stockMap.set(id, existing);
        }
      } else {
        let estProdIdx = estHeaderRow.findIndex(c => c.includes('produto'));
        if (estProdIdx === -1) estProdIdx = 0;
        let estQtdIdx = estHeaderRow.findIndex(c => c.includes('estoque atual') || c.includes('qtd atual'));
        if (estQtdIdx === -1) estQtdIdx = 1;

        for (let i = fileEstoque.headerRow + 1; i < fileEstoque.data.length; i++) {
          const row = fileEstoque.data[i];
          const prodRaw = row[estProdIdx] || '';
          const qtdRaw = row[estQtdIdx] || '';

          if (prodRaw.includes('-') && /^\d+\s*-/.test(prodRaw.trim())) {
            const parts = prodRaw.split('-');
            const id = parts[0].trim();
            const nome = parts.slice(1).join('-').trim() || prodRaw;
            const qtd = parseInt(qtdRaw.replace(/"/g, '').replace(/\./g, '').replace(',', '.'), 10);
            
            if (!isNaN(qtd) && id) {
              stockMap.set(id, { total: qtd, lotes: [], nome });
            }
          }
        }
      }

      // 4. Cruzamento de Dados (Matemática de Previsibilidade)
      const result: PredictabilityData[] = [];
      requestedProducts.forEach((req, id) => {
        const stockInfo = stockMap.get(id) || { total: 0, lotes: [], nome: '' };
        const estoqueAtual = stockInfo.total;
        const saldoProjetado = estoqueAtual - req.total;
        let status: PredictabilityData['Status'] = saldoProjetado < 0 ? 'Ruptura Predita' : 'Suficiente';
        let sugestaoSubstituicao: { nome: string; saldo: number } | undefined = undefined;
        
        if (status === 'Ruptura Predita') {
          // 1. Tentar pela lista de equivalências carregada
          const eq = equivalences.find(e => e.id === id);
          if (eq && eq.suggestionId && eq.suggestionId.trim() !== '') {
            const subInfo = stockMap.get(eq.suggestionId);
            if (subInfo && subInfo.total > 0) {
              status = 'Falta, mas com Substituto';
              sugestaoSubstituicao = { nome: subInfo.nome, saldo: subInfo.total };
            }
          }

          // 2. Fallback: Tentar pelo princípio ativo (lógica original)
          if (status === 'Ruptura Predita') {
            const parts = req.nome.split('-');
            const principioAtivo = parts[parts.length - 1].trim().toLowerCase();
            
            if (principioAtivo) {
              for (const [subId, subInfo] of stockMap.entries()) {
                if (subId !== id && subInfo.nome.toLowerCase().includes(principioAtivo) && subInfo.total > 0) {
                  status = 'Falta, mas com Substituto';
                  sugestaoSubstituicao = { nome: subInfo.nome, saldo: subInfo.total };
                  break;
                }
              }
            }
          }
        }
        
        const sortedLotes = [...stockInfo.lotes].sort((a, b) => {
          const [d1, m1, y1] = a.validade.split('/');
          const [d2, m2, y2] = b.validade.split('/');
          const date1 = new Date(`${y1}-${m1}-${d1}`);
          const date2 = new Date(`${y2}-${m2}-${d2}`);
          return date1.getTime() - date2.getTime();
        });

        result.push({
          Produto_ID: id,
          Produto_Nome: req.nome,
          Estoque_Atual: estoqueAtual,
          Total_Solicitado: req.total,
          Saldo_Projetado: saldoProjetado,
          Status: status,
          Solicitacoes: req.solicitacoes,
          Lotes: sortedLotes,
          Sugestao_Substituicao: sugestaoSubstituicao
        });
      });

      // Ordenar por Saldo Projetado (crescente) para que as rupturas apareçam primeiro
      result.sort((a, b) => a.Saldo_Projetado - b.Saldo_Projetado);

      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro desconhecido ao processar arquivos.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ 
    onDrop, 
    accept: { 'text/csv': ['.csv', '.txt'] },
    multiple: true
  } as any);

  const filteredData = useMemo(() => {
    return data.filter(item => {
      const matchesSearch = item.Produto_Nome.toLowerCase().includes(searchTerm.toLowerCase()) || 
                            item.Produto_ID.includes(searchTerm);
      const matchesRupture = showOnlyRupture ? item.Status === 'Ruptura Predita' : true;
      return matchesSearch && matchesRupture;
    });
  }, [data, searchTerm, showOnlyRupture]);

  const uniqueProductsCount = data.length;
  const ruptureCount = data.filter(d => d.Status === 'Ruptura Predita').length;
  const substituteCount = data.filter(d => d.Status === 'Falta, mas com Substituto').length;

  const exportToPDF = () => {
    const doc = new jsPDF();
    
    const dataToExport = selectedItems.size > 0 
      ? filteredData.filter(item => selectedItems.has(item.Produto_ID))
      : filteredData;
    
    doc.setFontSize(18);
    doc.text('Relatório de Previsibilidade de Estoque', 14, 22);
    
    doc.setFontSize(11);
    doc.setTextColor(100);
    doc.text(`Gerado em: ${new Date().toLocaleString('pt-BR')}`, 14, 30);
    doc.text(`Total de Produtos: ${dataToExport.length} | Filtro: ${selectedItems.size > 0 ? 'Seleção Manual' : 'Todos'}`, 14, 36);

    const tableColumn = ["ID", "Produto", "Estoque Atual", "Total Solicitado", "Saldo Projetado", "Status", "Sugestão", "Solicitações Pendentes", "Lote Recomendado"];
    const tableRows = dataToExport.map(item => {
      const loteRecomendado = item.Lotes && item.Lotes.length > 0 
        ? `${item.Lotes[0].lote}\n(Val: ${item.Lotes[0].validade})` 
        : '-';
        
      return [
        item.Produto_ID,
        item.Produto_Nome,
        item.Estoque_Atual.toLocaleString('pt-BR'),
        item.Total_Solicitado.toLocaleString('pt-BR'),
        item.Saldo_Projetado.toLocaleString('pt-BR'),
        item.Status,
        item.Sugestao_Substituicao ? `${item.Sugestao_Substituicao.nome} (Saldo: ${item.Sugestao_Substituicao.saldo})` : '-',
        item.Solicitacoes.map(s => `${s.id} (${s.qt} un)`).join('\n'),
        loteRecomendado
      ];
    });

    autoTable(doc, {
      head: [tableColumn],
      body: tableRows,
      startY: 45,
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [79, 70, 229] },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      didParseCell: function(data) {
        if (data.section === 'body' && data.column.index === 5) {
          if (data.cell.raw === 'Ruptura Predita') {
            data.cell.styles.textColor = [220, 38, 38]; // red-600
            data.cell.styles.fontStyle = 'bold';
          } else if (data.cell.raw === 'Falta, mas com Substituto') {
            data.cell.styles.textColor = [217, 119, 6]; // amber-600
            data.cell.styles.fontStyle = 'bold';
          } else {
            data.cell.styles.textColor = [5, 150, 105]; // emerald-600
          }
        }
      }
    });

    doc.save('previsibilidade_estoque.pdf');
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <AlertOctagon className="w-6 h-6 text-indigo-600" />
            Previsibilidade de Estoque - Painel de Montagem
          </h1>
          <p className="text-slate-500 mt-1">
            Cruze pedidos pendentes com a posição atual de estoque para prever rupturas antes da separação.
          </p>
        </div>
        {data.length > 0 && (
          <button
            onClick={exportToPDF}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors font-medium shadow-sm"
          >
            <Download className="w-4 h-4" />
            Exportar PDF
          </button>
        )}
      </div>

      {/* Dropzone */}
      <div 
        {...getRootProps()} 
        className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer
          ${isDragActive ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300 hover:bg-slate-50 bg-white'}
        `}
      >
        <input {...getInputProps()} />
        <div className="flex flex-col items-center gap-3">
          <UploadCloud className={`w-12 h-12 ${isDragActive ? 'text-indigo-500' : 'text-slate-400'}`} />
          <h3 className="text-lg font-medium text-slate-700">
            Arraste e solte os relatórios CSV aqui
          </h3>
          <p className="text-sm text-slate-500 max-w-md">
            1. Relatório de Solicitações (Demandas)<br/>
            2. Relatório de Itens da Solicitação<br/>
            3. Relatório de Posição de Estoque<br/>
            4. <strong>Opcional:</strong> Lista de Equivalências/Substitutos
          </p>
          <div className="flex gap-4 mt-2">
            <div className={`flex items-center gap-1 text-xs ${filesLoaded.demandas ? 'text-emerald-600' : 'text-slate-400'}`}>
              <CheckCircle className="w-3 h-3" /> Demandas
            </div>
            <div className={`flex items-center gap-1 text-xs ${filesLoaded.itens ? 'text-emerald-600' : 'text-slate-400'}`}>
              <CheckCircle className="w-3 h-3" /> Itens
            </div>
            <div className={`flex items-center gap-1 text-xs ${filesLoaded.estoque ? 'text-emerald-600' : 'text-slate-400'}`}>
              <CheckCircle className="w-3 h-3" /> Estoque
            </div>
            <div className={`flex items-center gap-1 text-xs ${filesLoaded.equivalencias ? 'text-emerald-600' : 'text-slate-400'}`}>
              <Database className="w-3 h-3" /> Equivalências
            </div>
          </div>
          <button className="mt-2 px-4 py-2 bg-white border border-slate-300 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50">
            Ou clique para selecionar os arquivos
          </button>
        </div>
      </div>

      {/* Status de Carregamento */}
      {loading && (
        <div className="flex justify-center py-4">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-lg flex items-start gap-3">
          <XCircle className="w-5 h-5 mt-0.5 flex-shrink-0" />
          <div>
            <h4 className="font-semibold">Erro ao processar arquivos</h4>
            <p className="text-sm mt-1">{error}</p>
          </div>
        </div>
      )}

      {/* Dashboard Content */}
      {data.length > 0 && (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
          
          {/* KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
              <div className="p-3 bg-indigo-100 text-indigo-600 rounded-lg">
                <Package className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-500">Produtos Únicos Solicitados</p>
                <p className="text-2xl font-bold text-slate-800">{uniqueProductsCount}</p>
              </div>
            </div>
            
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
              <div className={`p-3 rounded-lg ${ruptureCount > 0 ? 'bg-red-100 text-red-600' : 'bg-emerald-100 text-emerald-600'}`}>
                {ruptureCount > 0 ? <AlertTriangle className="w-6 h-6" /> : <CheckCircle className="w-6 h-6" />}
              </div>
              <div>
                <p className="text-sm font-medium text-slate-500">Ruptura Predita</p>
                <p className={`text-2xl font-bold ${ruptureCount > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                  {ruptureCount}
                </p>
              </div>
            </div>

            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
              <div className={`p-3 rounded-lg ${substituteCount > 0 ? 'bg-amber-100 text-amber-600' : 'bg-slate-100 text-slate-400'}`}>
                <RefreshCw className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-500">Itens Salváveis (Com Substituto)</p>
                <p className={`text-2xl font-bold ${substituteCount > 0 ? 'text-amber-600' : 'text-slate-400'}`}>
                  {substituteCount}
                </p>
              </div>
            </div>
          </div>

          {/* Action Bar */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row gap-4 justify-between items-center">
            <div className="relative w-full sm:w-96">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text"
                placeholder="Pesquisar produto por nome ou ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>
            
            <label className="flex items-center gap-2 cursor-pointer">
              <div className="relative">
                <input 
                  type="checkbox" 
                  className="sr-only"
                  checked={showOnlyRupture}
                  onChange={(e) => setShowOnlyRupture(e.target.checked)}
                />
                <div className={`block w-10 h-6 rounded-full transition-colors ${showOnlyRupture ? 'bg-red-500' : 'bg-slate-300'}`}></div>
                <div className={`absolute left-1 top-1 bg-white w-4 h-4 rounded-full transition-transform ${showOnlyRupture ? 'translate-x-4' : ''}`}></div>
              </div>
              <span className="text-sm font-medium text-slate-700 flex items-center gap-1">
                <Filter className="w-4 h-4" />
                Mostrar apenas Ruptura Predita
              </span>
            </label>
          </div>

          {/* Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="p-4 w-10">
                      <input 
                        type="checkbox" 
                        checked={selectedItems.size === filteredData.length && filteredData.length > 0}
                        onChange={toggleSelectAll}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                    </th>
                    <th className="p-4 w-10"></th>
                    <th className="p-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Produto</th>
                    <th className="p-4 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">Estoque Atual</th>
                    <th className="p-4 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">Total Solicitado</th>
                    <th className="p-4 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">Saldo Projetado</th>
                    <th className="p-4 text-xs font-semibold text-slate-500 uppercase tracking-wider text-center">Status</th>
                    <th className="p-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Sugestão de Substituição</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredData.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-slate-500">
                        Nenhum produto encontrado com os filtros atuais.
                      </td>
                    </tr>
                  ) : (
                    filteredData.map((item) => {
                      const isRupture = item.Status === 'Ruptura Predita';
                      const isExpanded = expandedRows.has(item.Produto_ID);
                      return (
                        <React.Fragment key={item.Produto_ID}>
                          <tr 
                            onClick={() => toggleRow(item.Produto_ID)}
                            className={`transition-colors cursor-pointer ${
                              isRupture ? 'bg-red-50 hover:bg-red-100' : 
                              item.Status === 'Falta, mas com Substituto' ? 'bg-amber-50 hover:bg-amber-100' : 
                              'hover:bg-slate-50'
                            }`}
                          >
                            <td className="p-4 w-10" onClick={(e) => e.stopPropagation()}>
                              <input 
                                type="checkbox" 
                                checked={selectedItems.has(item.Produto_ID)}
                                onChange={() => toggleSelectItem(item.Produto_ID)}
                                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                              />
                            </td>
                            <td className="p-4 w-10">
                              {isExpanded ? <ChevronUp className="w-5 h-5 text-slate-400" /> : <ChevronDown className="w-5 h-5 text-slate-400" />}
                            </td>
                            <td className="p-4">
                              <div className="flex flex-col">
                                <span className={`font-medium ${isRupture ? 'text-red-900' : item.Status === 'Falta, mas com Substituto' ? 'text-amber-900' : 'text-slate-800'}`}>
                                  {item.Produto_Nome}
                                </span>
                                <span className={`text-xs ${isRupture ? 'text-red-700' : item.Status === 'Falta, mas com Substituto' ? 'text-amber-700' : 'text-slate-500'}`}>
                                  ID: {item.Produto_ID}
                                </span>
                              </div>
                            </td>
                            <td className="p-4 text-right font-medium text-slate-700">
                              {item.Estoque_Atual.toLocaleString('pt-BR')}
                            </td>
                            <td className="p-4 text-right font-medium text-slate-700">
                              {item.Total_Solicitado.toLocaleString('pt-BR')}
                            </td>
                            <td className={`p-4 text-right font-bold ${isRupture ? 'text-red-600' : item.Status === 'Falta, mas com Substituto' ? 'text-amber-600' : 'text-emerald-600'}`}>
                              {item.Saldo_Projetado.toLocaleString('pt-BR')}
                            </td>
                            <td className="p-4 text-center">
                              {isRupture ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-red-100 text-red-700">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  Ruptura Predita
                                </span>
                              ) : item.Status === 'Falta, mas com Substituto' ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-700">
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  Substituto
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700">
                                  <CheckCircle className="w-3.5 h-3.5" />
                                  Suficiente
                                </span>
                              )}
                            </td>
                            <td className="p-4">
                              {item.Sugestao_Substituicao ? (
                                <div className="flex flex-col">
                                  <span className="text-sm font-medium text-amber-900">{item.Sugestao_Substituicao.nome}</span>
                                  <span className="text-xs text-amber-700">Saldo: {item.Sugestao_Substituicao.saldo.toLocaleString('pt-BR')}</span>
                                </div>
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-slate-50/50 border-b border-slate-200">
                              <td colSpan={8} className="p-0">
                                <div className="p-4 pl-14 animate-in slide-in-from-top-2 duration-200">
                                  <h4 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
                                    <FileText className="w-4 h-4 text-slate-400" />
                                    Solicitações Pendentes para este produto
                                  </h4>
                                  <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
                                    <table className="w-full text-left text-sm">
                                      <thead className="bg-slate-50 border-b border-slate-200">
                                        <tr>
                                          <th className="px-4 py-2 font-medium text-slate-500">Solicitação</th>
                                          <th className="px-4 py-2 font-medium text-slate-500">Data/Hora</th>
                                          <th className="px-4 py-2 font-medium text-slate-500 text-right">Quantidade</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {item.Solicitacoes.map((sol, idx) => (
                                          <tr key={idx} className="hover:bg-slate-50">
                                            <td className="px-4 py-2 font-medium text-slate-700">{sol.id}</td>
                                            <td className="px-4 py-2 text-slate-600">{sol.data}</td>
                                            <td className="px-4 py-2 text-right font-medium text-slate-700">{sol.qt.toLocaleString('pt-BR')}</td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>

                                  {item.Lotes && item.Lotes.length > 0 && (
                                    <div className="mt-6">
                                      <h4 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
                                        <Package className="w-4 h-4 text-slate-400" />
                                        Lotes Disponíveis (Ordem de Validade)
                                      </h4>
                                      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
                                        <table className="w-full text-left text-sm">
                                          <thead className="bg-slate-50 border-b border-slate-200">
                                            <tr>
                                              <th className="px-4 py-2 font-medium text-slate-500">Lote</th>
                                              <th className="px-4 py-2 font-medium text-slate-500">Validade</th>
                                              <th className="px-4 py-2 font-medium text-slate-500 text-right">Quantidade</th>
                                              <th className="px-4 py-2 font-medium text-slate-500 text-center">Ação Recomendada</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-slate-100">
                                            {item.Lotes.map((lote, idx) => (
                                              <tr key={idx} className={idx === 0 ? "bg-indigo-50/50" : "hover:bg-slate-50"}>
                                                <td className="px-4 py-2 font-medium text-slate-700">{lote.lote}</td>
                                                <td className="px-4 py-2 text-slate-600">{lote.validade}</td>
                                                <td className="px-4 py-2 text-right font-medium text-slate-700">{lote.quantidade.toLocaleString('pt-BR')}</td>
                                                <td className="px-4 py-2 text-center">
                                                  {idx === 0 && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-indigo-100 text-indigo-700 border border-indigo-200">
                                                      <AlertTriangle className="w-3 h-3" />
                                                      Dispensar Primeiro
                                                    </span>
                                                  )}
                                                </td>
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}
    </div>
  );
};
