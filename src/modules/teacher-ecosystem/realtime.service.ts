import { Injectable, type MessageEvent } from '@nestjs/common';
import { Observable, Subject, filter, interval, map, merge } from 'rxjs';

export interface RealtimePayload {
  targetUserIds: string[];
  event:
    | 'message.new'
    | 'message.read'
    | 'conversation.typing'
    | 'presence.update'
    | 'notification.new'
    | 'hire_request.updated'
    | 'contract.updated';
  data: Record<string, unknown>;
  timestamp: string;
}

@Injectable()
export class EcosystemRealtimeService {
  private readonly bus$ = new Subject<RealtimePayload>();
  private readonly presenceMap = new Map<
    string,
    { status: 'ONLINE' | 'AWAY' | 'OFFLINE'; lastSeenAt: number }
  >();

  emitToUsers(
    targetUserIds: string[],
    event: RealtimePayload['event'],
    data: Record<string, unknown>,
  ): void {
    const uniqueTargets = Array.from(new Set(targetUserIds.filter(Boolean)));
    if (uniqueTargets.length === 0) return;
    this.bus$.next({
      targetUserIds: uniqueTargets,
      event,
      data,
      timestamp: new Date().toISOString(),
    });
  }

  setPresence(userId: string, status: 'ONLINE' | 'AWAY' | 'OFFLINE'): void {
    this.presenceMap.set(userId, { status, lastSeenAt: Date.now() });
  }

  getPresence(userId: string): { status: 'ONLINE' | 'AWAY' | 'OFFLINE'; lastSeenAt: string | null } {
    const entry = this.presenceMap.get(userId);
    if (!entry) {
      return { status: 'OFFLINE', lastSeenAt: null };
    }
    const isStale = Date.now() - entry.lastSeenAt > 5 * 60 * 1000;
    return {
      status: isStale && entry.status === 'ONLINE' ? 'AWAY' : entry.status,
      lastSeenAt: new Date(entry.lastSeenAt).toISOString(),
    };
  }

  subscribeForUser(userId: string): Observable<MessageEvent> {
    this.setPresence(userId, 'ONLINE');

    const userEvents$ = this.bus$.pipe(
      filter((item) => item.targetUserIds.includes(userId)),
      map(
        (item): MessageEvent => ({
          type: item.event,
          data: {
            event: item.event,
            timestamp: item.timestamp,
            ...item.data,
          },
        }),
      ),
    );

    const heartbeat$ = interval(25_000).pipe(
      map((): MessageEvent => {
        this.setPresence(userId, 'ONLINE');
        return {
          type: 'ping',
          data: { event: 'ping', timestamp: new Date().toISOString() },
        };
      }),
    );

    return merge(userEvents$, heartbeat$);
  }
}
