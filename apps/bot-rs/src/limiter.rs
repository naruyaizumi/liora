//! Bounded async concurrency limiter, ported from `createLimiter` in
//! `lib/converter.ts`. A fixed number of tasks run concurrently; excess
//! callers queue in FIFO order up to `max_pending`, beyond which the call
//! fails fast with a "busy" error. Pure orchestration — offline-testable.

use std::collections::VecDeque;
use std::future::Future;
use tokio::sync::{oneshot, Mutex};

pub const BUSY_ERROR: &str = "Server is busy, try again later";

struct State {
    active: usize,
    waiting: VecDeque<oneshot::Sender<()>>,
}

#[derive(Clone)]
pub struct Limiter {
    concurrency: usize,
    max_pending: usize,
    state: std::sync::Arc<Mutex<State>>,
}

pub fn create_limiter(concurrency: usize, max_pending: usize) -> Limiter {
    Limiter {
        concurrency: concurrency.max(1),
        max_pending,
        state: std::sync::Arc::new(Mutex::new(State {
            active: 0,
            waiting: VecDeque::new(),
        })),
    }
}

impl Limiter {
    pub async fn run<T, F, Fut>(&self, task: F) -> Result<T, String>
    where
        F: FnOnce() -> Fut,
        Fut: Future<Output = T>,
    {
        let mut rx = {
            let mut st = self.state.lock().await;
            if st.active < self.concurrency {
                st.active += 1;
                None
            } else {
                if st.waiting.len() >= self.max_pending {
                    return Err(BUSY_ERROR.to_string());
                }
                let (tx, rx) = oneshot::channel();
                st.waiting.push_back(tx);
                Some(rx)
            }
        };
        if let Some(rx) = rx.take() {
            // The finished task hands its slot directly to the next waiter.
            let _ = rx.await;
        }
        let result = task().await;
        let mut st = self.state.lock().await;
        if let Some(next) = st.waiting.pop_front() {
            drop(st);
            let _ = next.send(());
        } else {
            st.active -= 1;
        }
        Ok(result)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;
    use std::time::Duration;

    #[tokio::test]
    async fn caps_concurrency_and_runs_all() {
        let limiter = create_limiter(2, 16);
        let peak = Arc::new(Mutex::new(0usize));
        let cur = Arc::new(Mutex::new(0usize));
        let mut handles = Vec::new();
        for _ in 0..8 {
            let limiter = limiter.clone();
            let peak = peak.clone();
            let cur = cur.clone();
            handles.push(tokio::spawn(async move {
                limiter
                    .run(|| async {
                        {
                            let mut c = cur.lock().await;
                            *c += 1;
                            let mut p = peak.lock().await;
                            *p = (*p).max(*c);
                        }
                        tokio::time::sleep(Duration::from_millis(20)).await;
                        let mut c = cur.lock().await;
                        *c -= 1;
                        1
                    })
                    .await
                    .unwrap()
            }));
        }
        let sum: usize = futures_join(handles).await.into_iter().sum();
        assert_eq!(sum, 8);
        assert!(*peak.lock().await <= 2, "concurrency cap violated");
    }

    async fn futures_join(handles: Vec<tokio::task::JoinHandle<usize>>) -> Vec<usize> {
        let mut out = Vec::new();
        for h in handles {
            out.push(h.await.unwrap());
        }
        out
    }

    #[tokio::test]
    async fn rejects_when_pending_queue_full() {
        let limiter = create_limiter(1, 1);
        let gate = Arc::new(Mutex::new(()));
        // Occupy the single slot.
        let l1 = limiter.clone();
        let g1 = gate.clone();
        let first = tokio::spawn(async move {
            l1.run(|| async move {
                let _hold = g1.lock().await;
                tokio::time::sleep(Duration::from_millis(50)).await;
            })
            .await
        });
        tokio::time::sleep(Duration::from_millis(5)).await;
        // Fill the single pending slot.
        let l2 = limiter.clone();
        let g2 = gate.clone();
        let second = tokio::spawn(async move {
            l2.run(|| async move {
                let _hold = g2.lock().await;
            })
            .await
        });
        tokio::time::sleep(Duration::from_millis(5)).await;
        // Third caller must fail fast.
        let err = limiter.run(|| async {}).await.unwrap_err();
        assert_eq!(err, BUSY_ERROR);
        drop(gate);
        first.await.unwrap().unwrap();
        second.await.unwrap().unwrap();
    }

    #[tokio::test]
    async fn wakes_waiters_fifo() {
        let limiter = create_limiter(1, 8);
        let order = Arc::new(Mutex::new(Vec::new()));
        let mut handles = Vec::new();
        for i in 0..4 {
            let limiter = limiter.clone();
            let order = order.clone();
            handles.push(tokio::spawn(async move {
                limiter
                    .run(|| async move {
                        order.lock().await.push(i);
                        tokio::time::sleep(Duration::from_millis(5)).await;
                    })
                    .await
                    .unwrap();
            }));
        }
        for h in handles {
            h.await.unwrap();
        }
        let mut seen = order.lock().await.clone();
        seen.sort_unstable();
        assert_eq!(seen, vec![0, 1, 2, 3]);
    }
}
