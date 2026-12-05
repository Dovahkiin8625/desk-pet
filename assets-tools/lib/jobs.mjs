// 任务队列：出图出片是慢活，一次只跑一个，界面上看得见进度。
import { randomUUID } from 'node:crypto';

/**
 * 建一个串行队列。
 *
 * emit(event) 收到进度：{ id, label, status, index, total, error }
 * status：running / done / failed
 */
export function createJobs(emit) {
  const queue = [];
  let running = false;

  async function drain() {
    if (running) return;
    running = true;
    while (queue.length) {
      const job = queue.shift();
      const index = job.index;
      const total = job.total;
      try {
        emit({ id: job.id, label: job.label, status: 'running', index, total });
        const result = await job.fn((progress) => {
          emit({ id: job.id, label: job.label, status: 'running', index, total, progress });
        });
        emit({ id: job.id, label: job.label, status: 'done', index, total, result });
      } catch (err) {
        emit({ id: job.id, label: job.label, status: 'failed', index, total, error: String(err?.message || err) });
      }
    }
    running = false;
  }

  return {
    /** 加一批任务（每项一个 label 与一个函数）。 */
    add(items) {
      const jobs = items.map((item, i) => ({
        id: randomUUID(),
        label: item.label,
        index: i + 1,
        total: items.length,
        fn: item.fn,
      }));
      queue.push(...jobs);
      emit({ type: 'queued', total: jobs.length });
      drain();
      return jobs.map((j) => j.id);
    },
    /** 队列里还剩多少。 */
    pending() {
      return queue.length;
    },
  };
}
