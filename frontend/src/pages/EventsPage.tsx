import { RealtimeDriveState } from '../hooks/useRealtimeData';
import { EventFeedTable } from '../components/EventFeedTable';

interface EventsPageProps {
  data: RealtimeDriveState;
}

export function EventsPage({ data }: EventsPageProps) {
  return (
    <div className="space-y-4">
      <EventFeedTable
        events={data.events}
        showFilters={true}
        title="Toàn bộ lịch sử biến động thư mục & tệp tin"
      />
    </div>
  );
}
