import React from 'react';
import { LineChart as ReLineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { LineChart } from 'lucide-react';
import { HealthHistoryEntry } from '../../services/firebase';

interface PlantHealthChartProps {
  healthHistory: HealthHistoryEntry[];
}

export const PlantHealthChart: React.FC<PlantHealthChartProps> = ({ healthHistory }) => {
  if (!healthHistory || healthHistory.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-48 text-muted space-y-2">
        <LineChart className="w-8 h-8 opacity-20" />
        <p className="text-[10px] uppercase font-bold tracking-widest">No Trend Data Yet</p>
      </div>
    );
  }

  const data = healthHistory.map(h => ({
    date: h.createdAt?.toDate ? h.createdAt.toDate().toLocaleDateString(undefined, {month: 'short', day: 'numeric'}) : 'Now',
    score: h.healthScore,
    note: h.note,
    mood: h.mood
  }));

  return (
    <div className="h-48 w-full mt-2">
      <ResponsiveContainer width="100%" height="100%">
        <ReLineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E8EFEC" vertical={false} />
          <XAxis 
            dataKey="date" 
            stroke="#90A38A" 
            fontSize={10} 
            tickLine={false} 
            axisLine={false}
          />
          <YAxis 
            domain={[0, 100]} 
            stroke="#90A38A" 
            fontSize={10} 
            tickLine={false} 
            axisLine={false} 
            hide
          />
          <Tooltip 
            content={({ active, payload }) => {
              if (active && payload && payload.length) {
                const data = payload[0].payload;
                return (
                  <div className="bg-[var(--surface)] p-3 border border-[var(--border)] rounded-[var(--radius-component)] shadow-[var(--shadow)] text-[10px] space-y-1 z-50">
                    <p className="font-bold text-[var(--text-primary)]">{data.date}</p>
                    <p className="text-[var(--primary)] font-bold text-sm">Health: {data.score}%</p>
                    <p className="text-teal-700 uppercase font-bold tracking-widest">{data.mood}</p>
                    {data.note && <p className="text-[#5A6D57] italic border-t border-[var(--border)] pt-1 mt-1 max-w-[150px] leading-snug">{data.note}</p>}
                  </div>
                );
              }
              return null;
            }}
          />
          <Line 
            type="monotone" 
            dataKey="score" 
            stroke="#2C4718" 
            strokeWidth={3} 
            dot={{ fill: '#2C4718', r: 4, strokeWidth: 2, stroke: '#FEFEFE' }}
            activeDot={{ r: 6, fill: '#2C4718', stroke: '#E2FECE', strokeWidth: 3 }}
            animationDuration={1500}
          />
        </ReLineChart>
      </ResponsiveContainer>
    </div>
  );
};
