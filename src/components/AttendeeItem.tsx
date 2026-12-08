import React from 'react';
import { Attendee } from '../types';
import { GripVertical, Pencil, Trash2 } from 'lucide-react';

interface Props {
  key?: React.Key;
  attendee: Attendee;
  sourceSeatId?: string | null;
  className?: string;
  isSmall?: boolean;
  onEdit?: (attendee: Attendee) => void;
  onDelete?: (attendee: Attendee) => void;
}

export function AttendeeItem({ attendee, sourceSeatId = null, className = '', isSmall = false, onEdit, onDelete }: Props) {
  const displayName = attendee.name.split(' ')[0]; // Use surname
  const shortName = displayName.substring(0, 2);

  const handleDragStart = (e: React.DragEvent) => {
    e.stopPropagation();
    e.dataTransfer.setData(
      'application/json',
      JSON.stringify({ type: 'person', attendeeId: attendee.id, sourceSeatId })
    );
    e.dataTransfer.effectAllowed = 'move';
    
    // Add visual feedback during drag
    setTimeout(() => {
      if (e.target instanceof HTMLElement) {
        e.target.style.opacity = '0.5';
      }
    }, 0);
  };

  const handleDragEnd = (e: React.DragEvent) => {
    if (e.target instanceof HTMLElement) {
      e.target.style.opacity = '1';
    }
  };

  if (isSmall) {
    return (
      <div
        draggable
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        className={`w-10 h-6 px-1 rounded shadow-sm border border-white flex items-center justify-center text-white text-[10px] font-bold leading-none cursor-grab active:cursor-grabbing hover:scale-105 transition-transform ${attendee.color} ${className}`}
        title={`${attendee.name} - ${attendee.department}`}
      >
        <span className="truncate">{shortName}</span>
      </div>
    );
  }

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      className={`group flex items-center gap-3 p-2 bg-white border rounded-lg shadow-sm cursor-grab active:cursor-grabbing hover:border-gray-300 hover:shadow-md transition-all ${className}`}
    >
      <div className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center text-white text-xs font-bold shadow-inner ${attendee.color}`}>
        {attendee.name.charAt(0)}
      </div>
      <div className="flex-1 min-w-0 flex items-center">
        <div className="flex-1 min-w-0 pr-2">
          <p className="text-sm font-semibold text-gray-800 truncate">{attendee.name}</p>
          <p className="text-xs text-gray-500 truncate">{attendee.department}</p>
        </div>
        
        {/* Actions inside list item */}
        {(onEdit || onDelete) && (
           <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity" onPointerDown={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()}>
             {onEdit && (
               <button 
                 type="button"
                 onClick={() => onEdit(attendee)}
                 className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded"
               >
                 <Pencil className="w-3.5 h-3.5" />
               </button>
             )}
             {onDelete && (
               <button 
                 type="button"
                 onClick={() => onDelete(attendee)}
                 className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded"
               >
                 <Trash2 className="w-3.5 h-3.5" />
               </button>
             )}
           </div>
        )}
      </div>
      
      {(!onEdit && !onDelete) && (
        <GripVertical className="w-4 h-4 text-gray-400 flex-shrink-0" />
      )}
    </div>
  );
}
