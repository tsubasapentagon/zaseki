import React from 'react';
import { TableElement, Attendee } from '../types';
import { AttendeeItem } from './AttendeeItem';

interface Props {
  table: TableElement;
  assignments: Record<string, string>; // seatId -> attendeeId
  attendencesMap: Record<string, Attendee>;
  onDropToSeat: (seatId: string, attendeeId: string, sourceSeatId: string | null) => void;
}

export function TableGroup({ table, assignments, attendencesMap, onDropToSeat }: Props) {
  const seats = Array.from({ length: table.seatCount }).map((_, i) => {
    return {
      index: i,
      id: `${table.id}-${i}`,
    };
  });

  const handleDragOverArea = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDropOnSeat = (e: React.DragEvent, seatId: string) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      const dataStr = e.dataTransfer.getData('application/json');
      if (!dataStr) return;
      const data = JSON.parse(dataStr);
      if (data.type === 'person' && data.attendeeId) {
        onDropToSeat(seatId, data.attendeeId, data.sourceSeatId);
      }
    } catch (err) {
      console.error("Failed to parse drag data", err);
    }
  };

  const handleTableDragStart = (e: React.DragEvent) => {
    e.dataTransfer.setData(
      'application/json',
      JSON.stringify({ type: 'element_move', id: table.id })
    );
    e.dataTransfer.effectAllowed = 'move';
  };

  return (
    <div 
      className="relative flex items-center justify-center w-40 h-40 group cursor-move"
      draggable
      onDragStart={handleTableDragStart}
    >
      {/* Table Graphic */}
      <div className="absolute inset-4 bg-amber-50 rounded-full border-4 border-amber-200 shadow-sm flex items-center justify-center z-10 transition-colors group-hover:border-amber-300">
        <div className="flex flex-col items-center">
          <span className="text-amber-900 font-bold text-sm tracking-tight">{table.name}</span>
          <span className="text-amber-700/60 text-[10px]">{table.seatCount}名</span>
        </div>
      </div>

      {/* Seats */}
      {seats.map((seat) => {
        const angle = (seat.index / table.seatCount) * 2 * Math.PI - Math.PI / 2;
        const radius = 64; 
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;
        
        const attendeeId = assignments[seat.id];
        const attendee = attendeeId ? attendencesMap[attendeeId] : null;

        return (
          <div
            key={seat.id}
            onDragOver={handleDragOverArea}
            onDrop={(e) => handleDropOnSeat(e, seat.id)}
            className="absolute z-20 flex items-center justify-center"
            style={{
              transform: `translate(${x}px, ${y}px)`,
              width: '44px',
              height: '30px',
            }}
          >
            {/* Outline/Placeholder for drop */}
            <div className={`w-10 h-6 rounded border-2 border-dashed ${attendee ? 'border-transparent' : 'border-gray-300 hover:border-blue-400 hover:bg-blue-50'} flex items-center justify-center transition-colors absolute`} />
            
            {attendee && (
              <div className="relative z-30">
                <AttendeeItem attendee={attendee} sourceSeatId={seat.id} isSmall />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
