import React, { useState, useMemo, useRef, useEffect } from 'react';
import { initialElements, mockAttendees } from './data';
import { AttendeeItem } from './components/AttendeeItem';
import { TableGroup } from './components/TableGroup';
import { LayoutElement, TableElement, Attendee } from './types';
import { Users, LayoutTemplate, Download, RefreshCcw, ListChecks, Plus, Upload, Save, FolderOpen, Trash2, Code, FileSpreadsheet } from 'lucide-react';
import Papa from 'papaparse';
import { jsPDF } from 'jspdf';
import * as htmlToImage from 'html-to-image';

interface LayoutPreset {
  id: string;
  name: string;
  elements: LayoutElement[];
}

const DEPARTMENTS = [
  { name: '役員', color: 'bg-red-500' },
  { name: '営業', color: 'bg-blue-500' },
  { name: '開発', color: 'bg-green-500' },
  { name: '人事', color: 'bg-yellow-500' },
  { name: 'マーケティング', color: 'bg-purple-500' },
  { name: 'その他', color: 'bg-gray-500' },
];

export default function App() {
  const [elements, setElements] = useState<LayoutElement[]>(() => {
    try {
      const savedCurrent = localStorage.getItem('seating_current_elements');
      if (savedCurrent) {
        return JSON.parse(savedCurrent);
      }
      const saved = localStorage.getItem('seating_presets');
      if (saved) {
        const parsedPresets = JSON.parse(saved);
        const samplePreset = parsedPresets.find((p: LayoutPreset) => p.name === 'サンプルレイアウト');
        if (samplePreset) {
          return samplePreset.elements;
        }
      }
    } catch (e) {
      console.error("Failed to load presets", e);
    }
    return initialElements;
  });
  const [attendees, setAttendees] = useState<Attendee[]>(() => {
    try {
      const saved = localStorage.getItem('seating_current_attendees');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    return [];
  });
  const [assignments, setAssignments] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem('seating_current_assignments');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    return {};
  });
  const [activeTab, setActiveTab] = useState<'layout' | 'unassigned' | 'assigned'>('layout');
  const [isExporting, setIsExporting] = useState(false);
  
  // Auto-save effects
  useEffect(() => {
    localStorage.setItem('seating_current_elements', JSON.stringify(elements));
  }, [elements]);

  useEffect(() => {
    localStorage.setItem('seating_current_attendees', JSON.stringify(attendees));
  }, [attendees]);

  useEffect(() => {
    localStorage.setItem('seating_current_assignments', JSON.stringify(assignments));
  }, [assignments]);

  // Preset State
  const [presets, setPresets] = useState<LayoutPreset[]>(() => {
    try {
      const saved = localStorage.getItem('seating_presets');
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
       console.error(e);
    }
    return [];
  });
  const [showPresetModal, setShowPresetModal] = useState<'save' | 'load' | 'import' | null>(null);
  const [presetName, setPresetName] = useState('');
  const [importJsonContent, setImportJsonContent] = useState('');

  // Data Share / Handoff State
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareCode, setShareCode] = useState('');
  const [shareInputCode, setShareInputCode] = useState('');
  const [copiedShareCode, setCopiedShareCode] = useState(false);

  // Manual Add State
  const [newName, setNewName] = useState('');
  const [newDepartment, setNewDepartment] = useState('');
  const [editingAttendeeId, setEditingAttendeeId] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{ message: string; onConfirm: () => void } | null>(null);

  const canvasRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Get all table elements sorted
  const tableElements = useMemo(() => {
    return elements
      .filter((e): e is TableElement => e.type === 'table')
      .sort((a, b) => a.name.localeCompare(b.name, 'ja', { numeric: true, sensitivity: 'base' }));
  }, [elements]);

  // Split tables into chunks of 3 for a beautiful landscape page with zero vertical overflow
  const tableChunks = useMemo(() => {
    const chunks: TableElement[][] = [];
    const size = 3;
    for (let i = 0; i < tableElements.length; i += size) {
      chunks.push(tableElements.slice(i, i + size));
    }
    return chunks;
  }, [tableElements]);

  // Helper functions for full workspace handoff (elements, attendees, assignments)
  const exportAllDataToCode = () => {
    const exportData = {
      version: '1.0',
      elements,
      attendees,
      assignments
    };
    try {
      const jsonStr = JSON.stringify(exportData);
      const base64 = btoa(unescape(encodeURIComponent(jsonStr)));
      return base64;
    } catch (err) {
      console.error("Failed to export all data", err);
      return '';
    }
  };

  const importAllDataFromCode = (codeStr: string) => {
    try {
      const jsonStr = decodeURIComponent(escape(atob(codeStr.trim())));
      const parsed = JSON.parse(jsonStr);
      
      if (!parsed.elements || !parsed.attendees || !parsed.assignments) {
        throw new Error('必要なデータが含まれていません。');
      }
      
      setElements(parsed.elements);
      setAttendees(parsed.attendees);
      setAssignments(parsed.assignments);
      
      localStorage.setItem('seating_current_elements', JSON.stringify(parsed.elements));
      localStorage.setItem('seating_current_attendees', JSON.stringify(parsed.attendees));
      localStorage.setItem('seating_current_assignments', JSON.stringify(parsed.assignments));
      
      return true;
    } catch (err) {
      console.error("Failed to import data", err);
      return false;
    }
  };

  const attendencesMap = useMemo(() => {
    return attendees.reduce((acc, curr) => {
      acc[curr.id] = curr;
      return acc;
    }, {} as Record<string, typeof attendees[0]>);
  }, [attendees]);

  const unassignedAttendees = useMemo(() => {
    const assignedIds = new Set(Object.values(assignments));
    return attendees.filter(a => !assignedIds.has(a.id));
  }, [assignments, attendees]);

  const handleDropToSeat = (targetSeatId: string, attendeeId: string, sourceSeatId: string | null) => {
    setAssignments((prev) => {
      const next = { ...prev };
      const existingOccupantId = next[targetSeatId];
      if (sourceSeatId) {
        if (existingOccupantId) {
          next[sourceSeatId] = existingOccupantId;
        } else {
          delete next[sourceSeatId];
        }
      }
      next[targetSeatId] = attendeeId;
      return next;
    });
  };

  const handleCanvasDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (!canvasRef.current) return;

    try {
      const dataStr = e.dataTransfer.getData('application/json');
      if (!dataStr) return;
      const data = JSON.parse(dataStr);

      const rect = canvasRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      if (data.type === 'palette') {
        if (data.elemType === 'stage') {
          const newStage: LayoutElement = {
            id: `stage-${Date.now()}`,
            type: 'stage',
            x: x - 170, // center offset (340/2)
            y: y - 50,  // center offset (100/2)
            width: 340,
            height: 100,
          };
          setElements(prev => [...prev, newStage]);
        } else if (data.elemType === 'table') {
          const newTable: LayoutElement = {
            id: `table-${Date.now()}`,
            type: 'table',
            x: x - 80, // roughly center of 160x160 table
            y: y - 80,
            name: `Table ${elements.filter(e => e.type === 'table').length + 1}`,
            seatCount: data.seatCount || 8
          };
          setElements(prev => [...prev, newTable]);
        }
      } else if (data.type === 'element_move') {
        setElements(prev => prev.map(el => {
          if (el.id === data.id) {
             const ox = el.type === 'stage' ? 170 : 80;
             const oy = el.type === 'stage' ? 50 : 80;
             return { ...el, x: x - ox, y: y - oy };
          }
          return el;
        }));
      } else if (data.type === 'person') {
        // Dragged person to empty canvas space => unassign them
        if (data.sourceSeatId) {
          setAssignments(prev => {
            const next = { ...prev };
            delete next[data.sourceSeatId];
            return next;
          });
        }
      }
    } catch (err) {
      console.error("Failed to process drop on canvas", err);
    }
  };

  const handleDragOverCanvas = (e: React.DragEvent) => {
    e.preventDefault(); // This is enough to allow dropping
  };

  const handlePaletteDragStart = (e: React.DragEvent, payload: any) => {
    e.dataTransfer.setData('application/json', JSON.stringify(payload));
    e.dataTransfer.effectAllowed = 'copyMove';
  };

  const handleDropToUnassigned = (e: React.DragEvent) => {
    e.preventDefault();
    try {
      const dataStr = e.dataTransfer.getData('application/json');
      if (!dataStr) return;
      const data = JSON.parse(dataStr);
      if (data.type === 'person' && data.sourceSeatId) {
        setAssignments((prev) => {
          const next = { ...prev };
          delete next[data.sourceSeatId];
          return next;
        });
      }
    } catch (err) {
      console.error("Failed to parse drag data for unassigned", err);
    }
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    let departmentColor = 'bg-gray-500'; // Default
    const matchedDept = DEPARTMENTS.find(d => d.name === newDepartment.trim() || newDepartment.trim().includes(d.name));
    if (matchedDept) {
      departmentColor = matchedDept.color;
    } else if (newDepartment.trim()) {
      const colors = ['bg-indigo-500', 'bg-pink-500', 'bg-teal-500', 'bg-cyan-500', 'bg-fuchsia-500'];
      departmentColor = colors[Math.abs(newDepartment.length) % colors.length];
    }

    if (editingAttendeeId) {
      // Edit existing
      setAttendees(prev => prev.map(a => 
        a.id === editingAttendeeId 
          ? { ...a, name: newName.trim(), department: newDepartment.trim() || '未設定', color: departmentColor }
          : a
      ));
      setEditingAttendeeId(null);
    } else {
      // Add new
      const newAttendee: Attendee = {
        id: `attendee-${Date.now()}`,
        name: newName.trim(),
        department: newDepartment.trim() || '未設定',
        color: departmentColor,
      };
      setAttendees(prev => [newAttendee, ...prev]);
    }

    setNewName('');
    setNewDepartment('');
  };

  const handleEditAttendee = (attendee: Attendee) => {
    setEditingAttendeeId(attendee.id);
    setNewName(attendee.name);
    setNewDepartment(attendee.department === '未設定' ? '' : attendee.department);
    setActiveTab('unassigned'); // ensure form is visible
  };

  const handleDeleteAttendee = (attendee: Attendee) => {
    setConfirmDialog({
      message: `${attendee.name}を削除してよろしいですか？`,
      onConfirm: () => {
        setAttendees(prev => prev.filter(a => a.id !== attendee.id));
        
        // Also remove from assignments if assigned
        setAssignments(prev => {
          const next = { ...prev };
          let modified = false;
          Object.entries(next).forEach(([seat, attId]) => {
            if (attId === attendee.id) {
              delete next[seat];
              modified = true;
            }
          });
          return modified ? next : prev;
        });
        
        if (editingAttendeeId === attendee.id) {
          setEditingAttendeeId(null);
          setNewName('');
          setNewDepartment('');
        }
        setConfirmDialog(null);
      }
    });
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim()) return;
    const next = [...presets, { id: Date.now().toString(), name: presetName.trim(), elements }];
    setPresets(next);
    localStorage.setItem('seating_presets', JSON.stringify(next));
    setShowPresetModal(null);
    setPresetName('');
  };

  const handleLoadPreset = (preset: LayoutPreset) => {
    setConfirmDialog({
      message: `「${preset.name}」を読み込むと、現在の配置や座席の割り当てがリセットされます。よろしいですか？`,
      onConfirm: () => {
        setElements(preset.elements);
        setAssignments({});
        setConfirmDialog(null);
        setShowPresetModal(null);
      }
    });
  };

  const handleDeletePreset = (id: string, name: string) => {
    setConfirmDialog({
      message: `プリセット「${name}」を削除してもよろしいですか？`,
      onConfirm: () => {
        const next = presets.filter(p => p.id !== id);
        setPresets(next);
        localStorage.setItem('seating_presets', JSON.stringify(next));
        setConfirmDialog(null);
      }
    });
  };

  const handleCSVUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    Papa.parse<string[]>(file, {
      complete: (results) => {
        const rows = results.data;
        const newAttendees: Attendee[] = [];
        
        // Skip header row if it contains '名前' or 'name'
        let startIndex = 0;
        if (rows[0] && (rows[0][0]?.includes('名前') || rows[0][0]?.includes('氏名') || rows[0][0]?.toLowerCase().includes('name'))) {
          startIndex = 1;
        }

        for (let i = startIndex; i < rows.length; i++) {
          const row = rows[i];
          if (!row || !row[0]) continue;
          
          const name = row[0];
          const dept = row[1] || '未設定';
          
          let departmentColor = 'bg-gray-500';
          const matchedDept = DEPARTMENTS.find(d => d.name === dept || dept.includes(d.name));
          if (matchedDept) {
            departmentColor = matchedDept.color;
          } else if (dept) {
            const colors = ['bg-indigo-500', 'bg-pink-500', 'bg-teal-500', 'bg-cyan-500', 'bg-orange-500'];
            // Simple hash for consistent color
            let hash = 0;
            for (let j = 0; j < dept.length; j++) {
              hash = dept.charCodeAt(j) + ((hash << 5) - hash);
            }
            departmentColor = colors[Math.abs(hash) % colors.length];
          }

          newAttendees.push({
            id: `attendee-csv-${Date.now()}-${i}`,
            name: name,
            department: dept,
            color: departmentColor,
          });
        }

        if (newAttendees.length > 0) {
          setAttendees(prev => [...prev, ...newAttendees]);
        }
        
        // Reset file input
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      },
      error: (error) => {
        console.error("Error parsing CSV:", error);
        alert("CSVの読み込みに失敗しました。");
      }
    });
  };

  const exportPDF = async () => {
    if (!canvasRef.current) return;
    setIsExporting(true);

    try {
      const pdf = new jsPDF('landscape', 'pt', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();

      // 1. Capture Canvas Layout (Page 1)
      const canvasEl = canvasRef.current;
      const imgData = await htmlToImage.toJpeg(canvasEl, { quality: 0.9, pixelRatio: 2 });
      
      const imgRatio = canvasEl.offsetWidth / canvasEl.offsetHeight;
      let drawWidth = pdfWidth;
      let drawHeight = pdfWidth / imgRatio;
      
      if (drawHeight > pdfHeight) {
         drawHeight = pdfHeight;
         drawWidth = pdfHeight * imgRatio;
      }
      
      const xPos = (pdfWidth - drawWidth) / 2;
      const yPos = (pdfHeight - drawHeight) / 2;
      
      pdf.addImage(imgData, 'JPEG', xPos, yPos, drawWidth, drawHeight);

      // 2. Capture Lists (Page 2, 3, ...)
      const pageCount = tableChunks.length;

      for (let i = 0; i < pageCount; i++) {
        const pageEl = document.getElementById(`pdf-page-${i}`);
        if (pageEl) {
          const listImgData = await htmlToImage.toJpeg(pageEl, { quality: 0.9, pixelRatio: 2 });
          pdf.addPage();
          pdf.addImage(listImgData, 'JPEG', 0, 0, pdfWidth, pdfHeight);
        }
      }

      pdf.save('seating-layout.pdf');
    } catch (err) {
      console.error(err);
      alert("PDF生成に失敗しました。");
    } finally {
      setIsExporting(false);
    }
  };

  const exportCSV = () => {
    try {
      // CSV headers: テーブル, 名前, 部署
      const headers = ['テーブル', '名前', '部署'];
      const csvRows = [headers.join(',')];

      // For each sorted table, get assigned attendees
      tableElements.forEach(table => {
        const tableAssignments = Array.from({ length: table.seatCount })
          .map((_, i) => assignments[`${table.id}-${i}`])
          .filter((id): id is string => Boolean(id));

        tableAssignments.forEach(attId => {
          const attendee = attendencesMap[attId];
          if (attendee) {
            // Helper to escape values safely for CSV format (Excel compatible)
            const escapeCSVValue = (val: string) => {
              const cleaned = val.replace(/"/g, '""');
              return `"${cleaned}"`;
            };
            const row = [
              escapeCSVValue(table.name),
              escapeCSVValue(attendee.name),
              escapeCSVValue(attendee.department || '')
            ];
            csvRows.push(row.join(','));
          }
        });
      });

      // Join rows with CRLF and prepended UTF-8 BOM so Japanese letters show correctly in Excel
      const csvContent = '\uFEFF' + csvRows.join('\r\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', 'seating-assignments.csv');
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error("Failed to export CSV", err);
      alert("CSVの出力に失敗しました。");
    }
  };

  const currentAssignedCount = attendees.length - unassignedAttendees.length;

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden font-sans relative">
      
      {/* Hidden Container for PDF Lists Generation */}
      <div className="fixed top-[-9999px] left-[-9999px]" style={{ width: '1123px' }}>
        {tableChunks.map((chunk, pageIndex) => (
          <div 
            key={pageIndex}
            id={`pdf-page-${pageIndex}`}
            className="bg-white p-8 flex flex-col justify-between"
            style={{ width: '1123px', height: '794px', boxSizing: 'border-box', backgroundColor: 'white', color: 'black' }}
          >
            <div>
              <div className="flex justify-between items-center border-b-2 border-gray-800 pb-2 mb-4" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #1f2937', paddingBottom: '8px', marginBottom: '16px' }}>
                <h1 className="text-xl font-bold text-gray-900" style={{ fontSize: '20px', fontWeight: 'bold', color: '#111827' }}>座席割り当てリスト</h1>
                <span className="text-xs font-semibold text-gray-500" style={{ fontSize: '12px', fontWeight: '600', color: '#6b7280' }}>{pageIndex + 1} / {tableChunks.length} ページ</span>
              </div>
              <div className="grid grid-cols-3 gap-6" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '24px' }}>
                {chunk.map(table => {
                  const tableAssignments = Array.from({ length: table.seatCount })
                    .map((_, i) => assignments[`${table.id}-${i}`])
                    .filter(Boolean);
                  
                  return (
                    <div key={table.id} className="border border-gray-200 rounded-lg p-3.5 bg-white shadow-sm flex flex-col" style={{ border: '1px solid #e5e7eb', borderRadius: '6px', padding: '14px', display: 'flex', flexDirection: 'column', backgroundColor: 'white' }}>
                      <div className="font-bold text-sm mb-2.5 bg-gray-50 px-2.5 py-1 rounded text-gray-800 border-b border-gray-100" style={{ fontWeight: 'bold', fontSize: '14px', marginBottom: '10px', backgroundColor: '#f9fafb', padding: '5px 10px', borderRadius: '4px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>{table.name}</span>
                        <span style={{ fontSize: '11px', fontWeight: 'normal', color: '#4b5563' }}>({tableAssignments.length}/{table.seatCount}名)</span>
                      </div>
                      <div className="flex flex-col gap-1 flex-1" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        {tableAssignments.map((attId) => {
                          const attendee = attendencesMap[attId];
                          return attendee ? (
                            <div key={attId} className="flex justify-between items-center text-xs border-b border-dashed border-gray-150 pb-0.5" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', borderBottom: '1px dashed #f3f4f6', paddingBottom: '3px' }}>
                              <span className="font-medium text-gray-800">{attendee.name}</span>
                              <span className="text-xs text-gray-500 px-1.5 py-0.5 bg-gray-50 rounded border border-gray-100" style={{ color: '#6b7280', fontSize: '10px', padding: '1px 4px', backgroundColor: '#f9fafb', borderRadius: '4px', border: '1px solid #f3f4f6' }}>{attendee.department}</span>
                            </div>
                          ) : null;
                        })}
                        {tableAssignments.length === 0 && (
                          <div className="text-xs text-gray-400 italic py-3 text-center" style={{ color: '#9ca3af', fontStyle: 'italic', padding: '12px 0', textAlign: 'center', fontSize: '11px' }}>着席メンバーなし</div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="text-center text-xs text-gray-400 border-t pt-2.5 mt-2" style={{ textAlign: 'center', fontSize: '10.5px', color: '#9ca3af', borderTop: '1px solid #f3f4f6', paddingTop: '10px', marginTop: '10px' }}>
              総会 座席レイアウト
            </div>
          </div>
        ))}
      </div>

      {/* Sidebar */}
      <aside className="w-80 bg-white border-r flex flex-col shadow-sm z-20 flex-shrink-0">
        <div className="flex border-b bg-gray-50/50">
          <button 
            className={`flex-1 py-3 text-[11px] font-semibold flex flex-col items-center gap-1 ${activeTab === 'layout' ? 'text-blue-600 border-b-2 border-blue-600 bg-white' : 'text-gray-500 hover:bg-gray-100'}`}
            onClick={() => setActiveTab('layout')}
          >
            <LayoutTemplate className="w-4 h-4" />
            レイアウト構成
          </button>
          <button 
            className={`flex-1 py-3 text-[11px] font-semibold flex flex-col items-center gap-1 ${activeTab === 'unassigned' ? 'text-blue-600 border-b-2 border-blue-600 bg-white' : 'text-gray-500 hover:bg-gray-100'}`}
            onClick={() => setActiveTab('unassigned')}
          >
            <Users className="w-4 h-4" />
            配置待ち ({unassignedAttendees.length})
          </button>
          <button 
            className={`flex-1 py-3 text-[11px] font-semibold flex flex-col items-center gap-1 ${activeTab === 'assigned' ? 'text-blue-600 border-b-2 border-blue-600 bg-white' : 'text-gray-500 hover:bg-gray-100'}`}
            onClick={() => setActiveTab('assigned')}
          >
            <ListChecks className="w-4 h-4" />
            テーブル ({elements.filter(e => e.type === 'table').length})
          </button>
        </div>
        
        <div 
          className="flex-1 overflow-y-auto p-4 bg-gray-50/30"
          onDragOver={(e) => {
             e.preventDefault();
             e.dataTransfer.dropEffect = 'move';
          }}
          onDrop={handleDropToUnassigned}
        >
          
          {/* LAYOUT TAB */}
          {activeTab === 'layout' && (
            <div className="space-y-4">
              <p className="text-sm text-gray-500 mb-2">ドラッグしてキャンバスに追加</p>
              
              <div 
                draggable
                onDragStart={(e) => handlePaletteDragStart(e, { type: 'palette', elemType: 'stage' })}
                className="p-4 bg-white border rounded-lg shadow-sm cursor-grab hover:border-blue-400 flex flex-col items-center"
              >
                <div className="w-full h-8 border-2 border-gray-800 bg-gray-100 flex items-center justify-center text-xs font-bold tracking-widest text-gray-800">STAGE</div>
                <div className="mt-2 text-sm font-medium text-gray-700 font-bold">ステージ</div>
              </div>

              {[4, 6, 8, 10, 12].map(seatCount => (
                <div 
                  key={seatCount}
                  draggable
                  onDragStart={(e) => handlePaletteDragStart(e, { type: 'palette', elemType: 'table', seatCount })}
                  className="p-4 bg-white border rounded-lg shadow-sm cursor-grab hover:border-blue-400 flex items-center gap-4"
                >
                  <div className="w-12 h-12 rounded-full border-2 border-amber-300 bg-amber-50 flex items-center justify-center shadow-inner">
                    <span className="text-amber-800 text-xs font-bold">{seatCount}席</span>
                  </div>
                  <div className="text-sm font-medium text-gray-700 font-bold">丸テーブル ({seatCount}名)</div>
                </div>
              ))}
            </div>
          )}

          {/* UNASSIGNED TAB */}
          {activeTab === 'unassigned' && (
            <div className="space-y-4 h-full flex flex-col">
              
              {/* Controls */}
              <div className="bg-white p-3 rounded-lg border shadow-sm space-y-3 shrink-0">
                <form onSubmit={handleAddMember} className="flex flex-col gap-2">
                  <div className="flex gap-2">
                    <input 
                      type="text" 
                      placeholder="名前" 
                      className="flex-1 w-full border rounded px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-blue-500/50"
                      value={newName}
                      onChange={e => setNewName(e.target.value)}
                      required
                    />
                    <input 
                      type="text" 
                      placeholder="部署" 
                      className="flex-1 w-24 border rounded px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-blue-500/50"
                      value={newDepartment}
                      onChange={e => setNewDepartment(e.target.value)}
                    />
                  </div>
                  <div className="flex gap-2">
                    <button type="submit" className="flex-1 flex items-center justify-center gap-1 bg-blue-50 text-blue-600 border border-blue-200 py-1.5 rounded text-sm font-medium hover:bg-blue-100 transition-colors">
                      {editingAttendeeId ? '更新' : <><Plus className="w-4 h-4" /> 追加</>}
                    </button>
                    {editingAttendeeId && (
                      <button 
                        type="button" 
                        onClick={() => {
                          setEditingAttendeeId(null);
                          setNewName('');
                          setNewDepartment('');
                        }}
                        className="px-3 bg-gray-50 text-gray-600 border border-gray-200 py-1.5 rounded text-sm font-medium hover:bg-gray-100 transition-colors"
                      >
                        取消
                      </button>
                    )}
                  </div>
                </form>

                <div className="relative">
                  <input 
                    type="file" 
                    accept=".csv"
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    onChange={handleCSVUpload}
                    ref={fileInputRef}
                  />
                  <button className="w-full flex items-center justify-center gap-2 bg-gray-50 border border-gray-200 py-2 rounded text-sm font-medium text-gray-700 hover:bg-gray-100 transition-colors">
                    <Upload className="w-4 h-4 text-gray-500" />
                    CSVアップロード
                  </button>
                </div>
              </div>

              {/* List */}
              <div className="flex-1 space-y-2 pb-10">
                {unassignedAttendees.length === 0 ? (
                  <div className="h-40 flex flex-col items-center justify-center text-gray-400 p-6 text-center border-2 border-dashed border-gray-200 rounded-xl mt-4 bg-white/50">
                    <Users className="w-10 h-10 mb-2 opacity-50" />
                    <p className="text-sm font-medium">配置待ちのメンバーはいません</p>
                    <p className="text-xs mt-1 text-gray-400">上から追加するかCSVから一括インポートしてください。</p>
                  </div>
                ) : (
                  unassignedAttendees.map(attendee => (
                    <AttendeeItem 
                      key={attendee.id} 
                      attendee={attendee} 
                      onEdit={handleEditAttendee}
                      onDelete={handleDeleteAttendee}
                    />
                  ))
                )}
              </div>
            </div>
          )}

          {/* ASSIGNED TAB */}
          {activeTab === 'assigned' && (
            <div className="space-y-4 pb-10">
               {elements.filter((e): e is TableElement => e.type === 'table').map(table => {
                 const tableAssignments = Array.from({ length: table.seatCount })
                   .map((_, i) => assignments[`${table.id}-${i}`])
                   .filter(Boolean);
                   
                 return (
                   <div key={table.id} className="bg-white border rounded-lg shadow-sm overflow-hidden">
                     <div className="px-3 py-2 bg-gray-100 border-b flex justify-between items-center">
                       <span className="font-bold text-sm text-gray-800">{table.name}</span>
                       <span className="text-xs text-gray-500">{tableAssignments.length} / {table.seatCount}</span>
                     </div>
                     <div className="p-2 space-y-1 min-h-[40px]">
                       {tableAssignments.length > 0 ? (
                         tableAssignments.map(attId => {
                           const attendee = attendencesMap[attId];
                           if (!attendee) return null;
                           // Find which seat they are in to support drag out from list
                           const seatIndex = Array.from({ length: table.seatCount }).findIndex((_, i) => assignments[`${table.id}-${i}`] === attId);
                           const seatId = `${table.id}-${seatIndex}`;
                           
                           return (
                             <AttendeeItem 
                               key={attId} 
                               attendee={attendee} 
                               sourceSeatId={seatId} 
                               className="!p-1.5 !shadow-none !border-gray-100 bg-gray-50" 
                               onEdit={handleEditAttendee}
                               onDelete={handleDeleteAttendee}
                             />
                           )
                         })
                       ) : (
                         <div className="text-xs text-gray-400 py-2 text-center h-full flex items-center justify-center">配置なし</div>
                       )}
                     </div>
                   </div>
                 )
               })}
            </div>
          )}

        </div>
      </aside>

      {/* Main Area */}
      <main className="flex-1 flex flex-col h-full overflow-hidden relative">
        <header className="h-16 border-b bg-white flex items-center justify-between px-6 shadow-sm z-10">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-gray-900">総会 座席レイアウト</h1>
            <p className="text-sm text-gray-500">ドラッグ＆ドロップで自由に配置できます</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-sm font-medium text-gray-600 bg-gray-100 px-3 py-1.5 rounded-md">
              配置済み: <span className="text-blue-600">{currentAssignedCount}</span> / {attendees.length}名
            </div>
            
            <div className="h-6 w-[1px] bg-gray-300 mx-1"></div>

            <button 
              onClick={() => setShowPresetModal('save')}
              className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-md transition-colors"
            >
              <Save className="w-4 h-4" />
              保存
            </button>
            <button 
              onClick={() => setShowPresetModal('load')}
              className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-md transition-colors"
            >
              <FolderOpen className="w-4 h-4" />
              読込
            </button>

            <div className="h-6 w-[1px] bg-gray-300 mx-1"></div>

            <button 
              onClick={() => { 
                setConfirmDialog({
                  message: '全ての配置とテーブル・ステージを初期化しますか？',
                  onConfirm: () => {
                    setAssignments({}); 
                    
                    let defaultElements = initialElements;
                    try {
                      const saved = localStorage.getItem('seating_presets');
                      if (saved) {
                        const parsedPresets = JSON.parse(saved);
                        const samplePreset = parsedPresets.find((p: LayoutPreset) => p.name === 'サンプルレイアウト');
                        if (samplePreset) {
                          defaultElements = samplePreset.elements;
                        }
                      }
                    } catch (e) {
                       // ignore
                    }
                    
                    setElements(defaultElements); 
                    setAttendees([]);
                    setConfirmDialog(null);
                  }
                });
              }}
              className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-gray-600 border rounded-md hover:bg-gray-50 transition-colors"
            >
              <RefreshCcw className="w-4 h-4" />
              リセット
            </button>

            <button 
              onClick={() => {
                const code = exportAllDataToCode();
                setShareCode(code);
                setShareInputCode('');
                setCopiedShareCode(false);
                setShowShareModal(true);
              }}
              className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-gray-600 border rounded-md hover:bg-gray-50 transition-colors"
            >
              <Code className="w-4 h-4" />
              データ引継ぎ
            </button>
            
            <button 
              onClick={exportCSV}
              className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-emerald-600 border border-emerald-200 bg-white rounded-md hover:bg-emerald-50 transition-colors shadow-sm"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              CSV出力
            </button>

            <button 
              onClick={exportPDF}
              disabled={isExporting}
              className="flex items-center gap-2 px-4 py-2 text-sm font-bold text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download className="w-4 h-4" />
              {isExporting ? '生成中...' : 'PDF出力'}
            </button>
          </div>
        </header>

        {/* Canvas Area */}
        <div className="flex-1 overflow-auto bg-[#eef0f3] p-8">
          <div 
            ref={canvasRef}
            className="w-[1280px] h-[950px] bg-white shadow-xl relative mx-auto"
            style={{
              backgroundImage: 'radial-gradient(#e5e7eb 1.5px, transparent 1.5px)',
              backgroundSize: '24px 24px'
            }}
            onDragOver={handleDragOverCanvas}
            onDrop={handleCanvasDrop}
          >
            {/* Render Elements */}
            {elements.map(el => {
              if (el.type === 'stage') {
                return (
                  <div 
                    key={el.id}
                    className="absolute group"
                    style={{ left: el.x, top: el.y, width: el.width, height: el.height }}
                  >
                    <div 
                      draggable
                      onDragStart={(e) => {
                         e.dataTransfer.setData('application/json', JSON.stringify({ type: 'element_move', id: el.id }));
                         e.dataTransfer.effectAllowed = 'move';
                      }}
                      className="w-full h-full cursor-move bg-gray-800 border-4 border-gray-900 text-white flex items-center justify-center font-bold tracking-[0.2em] shadow-lg hover:ring-4 ring-blue-500/30 transition-shadow"
                    >
                      STAGE
                    </div>
                    {activeTab === 'layout' && (
                      <button 
                        onClick={() => setElements(prev => prev.filter(e => e.id !== el.id))}
                        className="absolute -top-3 -right-3 bg-red-500 hover:bg-red-600 text-white rounded-full w-7 h-7 flex items-center justify-center shadow-lg hidden group-hover:flex z-50 transition-colors cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                );
              }
              if (el.type === 'table') {
                return (
                  <div 
                    key={el.id}
                    className="absolute group"
                    style={{ left: el.x, top: el.y }}
                  >
                    <TableGroup 
                      table={el}
                      assignments={assignments}
                      attendencesMap={attendencesMap}
                      onDropToSeat={handleDropToSeat}
                    />
                    {activeTab === 'layout' && (
                      <button 
                        onClick={() => {
                          setElements(prev => prev.filter(e => e.id !== el.id));
                          setAssignments(prev => {
                            const next = { ...prev };
                            Object.keys(next).forEach(key => {
                              if (key.startsWith(`${el.id}-`)) delete next[key];
                            });
                            return next;
                          });
                        }}
                        className="absolute top-0 right-0 bg-red-500 hover:bg-red-600 text-white rounded-full w-7 h-7 flex items-center justify-center shadow-lg hidden group-hover:flex z-[100] transition-colors cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                );
              }
              return null;
            })}
          </div>
        </div>
      </main>
      
      {isExporting && (
        <div className="absolute inset-0 bg-white/80 z-50 flex flex-col items-center justify-center backdrop-blur-sm">
          <div className="w-16 h-16 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4"></div>
          <p className="text-xl font-bold text-gray-800">PDFを生成中...</p>
          <p className="text-sm text-gray-500">レイアウトの規模により数秒かかる場合があります</p>
        </div>
      )}

      {/* Confirm Dialog */}
      {confirmDialog && (
        <div className="absolute inset-0 bg-black/50 z-50 flex items-center justify-center backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl w-[400px] overflow-hidden">
             <div className="p-6">
                <h3 className="text-lg font-bold text-gray-900 mb-2">確認</h3>
                <p className="text-gray-600">{confirmDialog.message}</p>
             </div>
             <div className="bg-gray-50 px-6 py-4 flex justify-end gap-3 border-t">
                <button 
                  onClick={() => setConfirmDialog(null)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded hover:bg-gray-50 transition-colors"
                >
                  キャンセル
                </button>
                <button 
                  onClick={confirmDialog.onConfirm}
                  className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded hover:bg-red-700 transition-colors shadow-sm"
                >
                  実行する
                </button>
             </div>
          </div>
        </div>
      )}

      {/* Preset Modal */}
      {showPresetModal && (
        <div className="absolute inset-0 bg-black/50 z-50 flex items-center justify-center backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl w-[520px] overflow-hidden flex flex-col max-h-[80vh]">
             <div className="p-4 border-b flex justify-between items-center bg-gray-50">
                <h3 className="text-lg font-bold text-gray-900">
                  {showPresetModal === 'save' ? 'レイアウトを保存' : showPresetModal === 'import' ? 'コードからインポート' : 'プリセットの読み込み'}
                </h3>
                <button 
                  onClick={() => {
                    setShowPresetModal(null);
                    setImportJsonContent('');
                    setPresetName('');
                  }} 
                  className="text-gray-400 hover:text-gray-600"
                >✕</button>
             </div>
             <div className="p-6 flex-1 overflow-y-auto">
                {showPresetModal === 'save' ? (
                  <form onSubmit={handleSavePreset} className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">プリセット名</label>
                      <input 
                        type="text" 
                        required
                        autoFocus
                        value={presetName}
                        onChange={e => setPresetName(e.target.value)}
                        placeholder="例: 会議室A（50名）"
                        className="w-full border rounded-md px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div className="flex justify-end pt-4">
                      <button 
                        type="submit"
                        disabled={!presetName.trim()}
                        className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded hover:bg-blue-700 transition-colors disabled:opacity-50"
                      >
                        保存する
                      </button>
                    </div>
                  </form>
                ) : showPresetModal === 'import' ? (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">JSONコード</label>
                      <textarea
                        value={importJsonContent}
                        onChange={e => setImportJsonContent(e.target.value)}
                        placeholder='[{"id":"table-1","type":"table","x":400,"y":300,...}]'
                        className="w-full h-32 border rounded-md px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm resize-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">プリセット名</label>
                      <input 
                        type="text" 
                        required
                        value={presetName}
                        onChange={e => setPresetName(e.target.value)}
                        placeholder="例: 会議室A（50名）"
                        className="w-full border rounded-md px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div className="flex justify-between pt-4">
                      <button 
                        onClick={() => {
                          setShowPresetModal('load');
                          setImportJsonContent('');
                          setPresetName('');
                        }}
                        className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded transition-colors"
                      >
                        戻る
                      </button>
                      <button 
                        onClick={() => {
                          try {
                            const parsed = JSON.parse(importJsonContent);
                            if (!Array.isArray(parsed)) throw new Error('配列ではありません');
                            
                            const newPreset: LayoutPreset = {
                              id: Date.now().toString(),
                              name: presetName.trim() || 'インポートされたレイアウト',
                              elements: parsed,
                            };
                            
                            const next = [...presets, newPreset];
                            setPresets(next);
                            localStorage.setItem('seating_presets', JSON.stringify(next));
                            
                            setShowPresetModal(null);
                            setImportJsonContent('');
                            setPresetName('');
                            alert('インポートに成功しました');
                          } catch (err) {
                            alert('JSONフォーマットが正しくありません');
                          }
                        }}
                        disabled={!importJsonContent.trim()}
                        className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded hover:bg-blue-700 transition-colors disabled:opacity-50"
                      >
                        インポート実行
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex justify-end">
                      <button 
                        onClick={() => setShowPresetModal('import')}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-700 bg-gray-100 rounded hover:bg-gray-200 transition-colors"
                      >
                        <Code className="w-3.5 h-3.5" />
                        コードからインポート
                      </button>
                    </div>
                    <div className="space-y-3">
                      {presets.length === 0 ? (
                        <p className="text-center text-gray-500 py-8">保存されたプリセットがありません</p>
                      ) : (
                        presets.map(p => (
                          <div key={p.id} className="flex items-center justify-between p-3 border rounded-lg hover:border-blue-300">
                            <div>
                              <p className="font-medium text-gray-800">{p.name}</p>
                              <p className="text-xs text-gray-500">テーブル数: {p.elements.filter((e: LayoutElement) => e.type === 'table').length}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button 
                                onClick={async () => {
                                  try {
                                    await navigator.clipboard.writeText(JSON.stringify(p.elements, null, 2));
                                    alert('JSONコードをコピーしました\n他の端末で「コードからインポート」に貼り付けて使用できます');
                                  } catch (err) {
                                    alert('コピーに失敗しました');
                                  }
                                }}
                                title="JSONコードをコピー"
                                className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                              >
                                <Code className="w-4 h-4" />
                              </button>
                              <div className="w-px h-4 bg-gray-200 mx-1"></div>
                              <button 
                                onClick={() => handleLoadPreset(p)}
                                className="px-3 py-1.5 text-xs font-medium text-blue-600 bg-blue-50 border border-blue-100 rounded hover:bg-blue-100 transition-colors"
                              >
                                読み込む
                              </button>
                              <button 
                                onClick={() => handleDeletePreset(p.id, p.name)}
                                className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
             </div>
          </div>
        </div>
      )}

      {showShareModal && (
        <div className="absolute inset-0 bg-black/50 z-50 flex items-center justify-center backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl w-[550px] overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-4 border-b flex justify-between items-center bg-gray-50">
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <Code className="w-5 h-5 text-blue-600" />
                座席データの引継ぎ・共有
              </h3>
              <button 
                onClick={() => setShowShareModal(false)} 
                className="text-gray-400 hover:text-gray-600 font-bold"
              >✕</button>
            </div>
            <div className="p-6 overflow-y-auto space-y-6">
              {/* Export Section */}
              <div className="space-y-2">
                <h4 className="text-sm font-bold text-gray-800">1. 現在のデータをコードとして書き出す（エクスポート）</h4>
                <p className="text-xs text-gray-500">
                  現在のテーブル配置、参加者一覧、および座席の割り当てデータがすべて含まれた引継ぎ用のコードです。コピーして他の人に送ることで、続きを別のPCで作業できます。
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareCode}
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                    className="flex-1 bg-gray-50 border rounded-md px-3 py-2 text-xs font-mono outline-none focus:ring-1 focus:ring-blue-500 select-all"
                  />
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(shareCode);
                      setCopiedShareCode(true);
                      setTimeout(() => setCopiedShareCode(false), 2000);
                    }}
                    className="px-4 py-2 bg-blue-600 text-white rounded-md text-xs font-bold hover:bg-blue-700 transition-colors shrink-0"
                  >
                    {copiedShareCode ? 'コピー完了！' : 'コードをコピー'}
                  </button>
                </div>
              </div>

              <div className="h-[1px] bg-gray-200"></div>

              {/* Import Section */}
              <div className="space-y-2">
                <h4 className="text-sm font-bold text-gray-800">2. コードからデータを復元する（インポート）</h4>
                <p className="text-xs text-gray-500">
                  受け取った引継ぎコードを以下に貼り付けて、データを完全に復元します。<br />
                  <span className="text-red-500 font-medium">※現在のデータは上書きされますのでご注意ください。</span>
                </p>
                <textarea
                  value={shareInputCode}
                  onChange={(e) => setShareInputCode(e.target.value)}
                  placeholder="ここにコードを貼り付けてください"
                  className="w-full h-24 border rounded-md px-3 py-2 text-xs font-mono outline-none focus:ring-1 focus:ring-blue-500 resize-none"
                />
                <div className="flex justify-end">
                  <button
                    onClick={() => {
                      if (!shareInputCode.trim()) return;
                      setConfirmDialog({
                        message: '引継ぎコードからデータを復元しますか？（現在のデータはすべて上書きされます）',
                        onConfirm: () => {
                          const success = importAllDataFromCode(shareInputCode);
                          if (success) {
                            setShowShareModal(false);
                            setConfirmDialog(null);
                            alert('データを正常に復元しました！');
                          } else {
                            alert('無効な引継ぎコードです。コードを確認してください。');
                          }
                        }
                      });
                    }}
                    disabled={!shareInputCode.trim()}
                    className="px-4 py-2 bg-emerald-600 text-white rounded-md text-xs font-bold hover:bg-emerald-700 transition-colors disabled:opacity-50"
                  >
                    データを復元
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
