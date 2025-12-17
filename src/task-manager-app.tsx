import { useState, useEffect } from 'react';
import { Plus, Trash2, Edit2, X, Check, LogOut } from 'lucide-react';

interface Task {
  id: number;
  title: string;
  description: string;
  status: 'pending' | 'in_progress' | 'done';
  created_at: string;
  updated_at: string;
}

type FilterType = 'all' | 'pending' | 'in_progress' | 'done';

const API_BASE_URL = 'http://localhost:8000/api';

const STATUSES = {
  pending: { label: 'Ожидает', color: '#eab308' },
  in_progress: { label: 'В процессе', color: '#3b82f6' },
  done: { label: 'Завершено', color: '#22c55e' }
};

const FILTERS: Record<FilterType, string> = {
  all: 'Все',
  pending: 'Ожидает',
  in_progress: 'В процессе',
  done: 'Завершено'
};

export default function TaskManager() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({ title: '', description: '' });
  const [filter, setFilter] = useState<FilterType>('all');
  const [editingTask, setEditingTask] = useState<number | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [showAuth, setShowAuth] = useState(true);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authData, setAuthData] = useState({ username: '', password: '' });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Проверка токена при загрузке
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      setIsAuthenticated(true);
      setShowAuth(false);
      fetchTasks();
    }
  }, []);

  // API функции
  const getAuthHeaders = () => {
    const token = localStorage.getItem('token');
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    };
  };

  const handleAuth = async () => {
    setError(null);
    setLoading(true);
    
    try {
      if (authMode === 'register') {
        const response = await fetch(`${API_BASE_URL}/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(authData)
        });
        
        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.detail || 'Ошибка регистрации');
        }
        
        setAuthMode('login');
        setError('Регистрация успешна! Войдите в систему.');
      } else {
        const credentials = btoa(`${authData.username}:${authData.password}`);
        const response = await fetch(`${API_BASE_URL}/auth/login`, {
          method: 'POST',
          headers: { 'Authorization': `Basic ${credentials}` }
        });
        
        if (!response.ok) {
          throw new Error('Неверные учётные данные');
        }
        
        const data = await response.json();
        localStorage.setItem('token', data.access_token);
        setIsAuthenticated(true);
        setShowAuth(false);
        fetchTasks();
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    setIsAuthenticated(false);
    setShowAuth(true);
    setTasks([]);
  };

  const fetchTasks = async () => {
    try {
      const url = filter === 'all' 
        ? `${API_BASE_URL}/tasks`
        : `${API_BASE_URL}/tasks?status=${filter}`;
      
      const response = await fetch(url, {
        headers: getAuthHeaders()
      });
      
      if (!response.ok) throw new Error('Ошибка загрузки задач');
      
      const data = await response.json();
      setTasks(data);
    } catch (err: any) {
      setError(err.message);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchTasks();
    }
  }, [filter, isAuthenticated]);

  const addTask = async () => {
    if (!formData.title.trim()) return;
    
    setError(null);
    try {
      const response = await fetch(`${API_BASE_URL}/tasks`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          title: formData.title,
          description: formData.description,
          status: 'pending'
        })
      });
      
      if (!response.ok) throw new Error('Ошибка создания задачи');
      
      setFormData({ title: '', description: '' });
      setShowForm(false);
      fetchTasks();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const updateTaskStatus = async (id: number, newStatus: Task['status']) => {
    try {
      const response = await fetch(`${API_BASE_URL}/tasks/${id}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ status: newStatus })
      });
      
      if (!response.ok) throw new Error('Ошибка обновления задачи');
      
      fetchTasks();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const deleteTask = async (id: number) => {
    try {
      const response = await fetch(`${API_BASE_URL}/tasks/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      
      if (!response.ok) throw new Error('Ошибка удаления задачи');
      
      fetchTasks();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const updateTask = async (id: number, updatedData: Partial<Task>) => {
    try {
      const response = await fetch(`${API_BASE_URL}/tasks/${id}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify(updatedData)
      });
      
      if (!response.ok) throw new Error('Ошибка обновления задачи');
      
      setEditingTask(null);
      fetchTasks();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Auth Screen
  if (showAuth) {
    return (
      <div style={styles.authContainer}>
        <div style={styles.authBox}>
          <h1 style={styles.authTitle}>Task Manager</h1>
          <p style={styles.authSubtitle}>
            {authMode === 'login' ? 'Войдите в систему' : 'Создайте аккаунт'}
          </p>
          
          {error && (
            <div style={{...styles.error, color: error.includes('успешна') ? '#22c55e' : '#ef4444'}}>
              {error}
            </div>
          )}
          
          <div style={styles.authForm}>
            <input
              type="text"
              placeholder="Имя пользователя"
              value={authData.username}
              onChange={(e) => setAuthData({...authData, username: e.target.value})}
              style={styles.authInput}
            />
            <input
              type="password"
              placeholder="Пароль"
              value={authData.password}
              onChange={(e) => setAuthData({...authData, password: e.target.value})}
              style={styles.authInput}
              onKeyPress={(e) => e.key === 'Enter' && handleAuth()}
            />
            <button
              onClick={handleAuth}
              disabled={loading}
              style={{...styles.authButton, opacity: loading ? 0.6 : 1}}
            >
              {loading ? 'Загрузка...' : authMode === 'login' ? 'Войти' : 'Зарегистрироваться'}
            </button>
            <button
              onClick={() => {
                setAuthMode(authMode === 'login' ? 'register' : 'login');
                setError(null);
              }}
              style={styles.authSwitchButton}
            >
              {authMode === 'login' ? 'Нет аккаунта? Зарегистрируйтесь' : 'Уже есть аккаунт? Войдите'}
            </button>
          </div>
          
          <div style={styles.demoNote}>
            <strong>Демо режим:</strong> Создайте тестовый аккаунт или используйте существующий
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.container}>
      <div style={styles.content}>
        {/* Header */}
        <div style={styles.header}>
          <div>
            <h1 style={styles.title}>Менеджер задач</h1>
            <p style={styles.subtitle}>REST API + React</p>
          </div>
          <button onClick={handleLogout} style={styles.logoutButton}>
            <LogOut size={20} />
            <span>Выйти</span>
          </button>
        </div>

        {error && (
          <div style={styles.errorBanner}>
            {error}
            <button onClick={() => setError(null)} style={styles.errorClose}>×</button>
          </div>
        )}

        {/* Controls */}
        <div style={styles.controls}>
          <button
            onClick={() => setShowForm(!showForm)}
            style={{...styles.addButton, ...(showForm ? styles.cancelButton : {})}}
          >
            {showForm ? <X size={20} /> : <Plus size={20} />}
            <span style={styles.buttonText}>{showForm ? 'Отменить' : 'Добавить задачу'}</span>
          </button>

          <div style={styles.filters}>
            {(Object.entries(FILTERS) as [FilterType, string][]).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setFilter(key)}
                style={{
                  ...styles.filterButton,
                  ...(filter === key ? styles.filterButtonActive : {})
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Add Task Form */}
        {showForm && (
          <div style={styles.form} className="animate-fadeIn">
            <div style={styles.formGroup}>
              <label style={styles.label}>Название задачи *</label>
              <input
                type="text"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                style={styles.input}
                placeholder="Введите название задачи"
              />
            </div>
            <div style={styles.formGroup}>
              <label style={styles.label}>Описание</label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                style={styles.textarea}
                rows={3}
                placeholder="Добавьте описание задачи"
              />
            </div>
            <button onClick={addTask} style={styles.submitButton}>
              Создать задачу
            </button>
          </div>
        )}

        {/* Tasks List */}
        <div style={styles.tasksList}>
          {tasks.length === 0 ? (
            <div style={styles.emptyState}>
              <p style={styles.emptyText}>
                {filter === 'all' ? 'Нет задач. Создайте первую!' : `Нет задач со статусом "${FILTERS[filter]}"`}
              </p>
            </div>
          ) : (
            tasks.map((task, index) => (
              <div
                key={task.id}
                style={{...styles.taskCard, animationDelay: `${index * 50}ms`}}
                className="animate-slideIn"
              >
                {editingTask === task.id ? (
                  <div style={styles.taskContent}>
                    <input
                      type="text"
                      defaultValue={task.title}
                      onBlur={(e) => updateTask(task.id, { title: e.target.value })}
                      style={styles.editInput}
                      autoFocus
                    />
                    <textarea
                      defaultValue={task.description}
                      onBlur={(e) => updateTask(task.id, { description: e.target.value })}
                      style={styles.editTextarea}
                      rows={3}
                    />
                  </div>
                ) : (
                  <div style={styles.taskContent}>
                    <div style={styles.taskHeader}>
                      <div style={styles.taskInfo}>
                        <h3 style={styles.taskTitle}>{task.title}</h3>
                        {task.description && (
                          <p style={styles.taskDescription}>{task.description}</p>
                        )}
                        <p style={styles.taskDate}>
                          Создано: {new Date(task.created_at).toLocaleString('ru-RU')}
                        </p>
                      </div>
                      <div style={styles.taskActions}>
                        <button
                          onClick={() => setEditingTask(task.id)}
                          style={styles.iconButton}
                          title="Редактировать"
                        >
                          <Edit2 size={18} />
                        </button>
                        <button
                          onClick={() => deleteTask(task.id)}
                          style={{...styles.iconButton, ...styles.deleteButton}}
                          title="Удалить"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </div>

                    <div style={styles.statusButtons}>
                      {(Object.entries(STATUSES) as [Task['status'], typeof STATUSES[Task['status']]][]).map(([status, config]) => (
                        <button
                          key={status}
                          onClick={() => updateTaskStatus(task.id, status)}
                          style={{
                            ...styles.statusButton,
                            ...(task.status === status ? {
                              backgroundColor: config.color,
                              color: 'white',
                              fontWeight: '600',
                              transform: 'scale(1.05)'
                            } : {
                              backgroundColor: config.color + '20',
                              color: config.color,
                              border: `1px solid ${config.color}40`
                            })
                          }}
                        >
                          {task.status === status && <Check size={16} style={{marginRight: '4px'}} />}
                          {config.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Stats */}
        {tasks.length > 0 && (
          <div style={styles.stats}>
            <h3 style={styles.statsTitle}>Статистика</h3>
            <div style={styles.statsGrid}>
              <div style={styles.statCard}>
                <div style={styles.statNumber}>{tasks.length}</div>
                <div style={styles.statLabel}>Всего</div>
              </div>
              {(Object.entries(STATUSES) as [Task['status'], typeof STATUSES[Task['status']]][]).map(([status, config]) => {
                const count = tasks.filter(t => t.status === status).length;
                return (
                  <div key={status} style={{...styles.statCard, backgroundColor: config.color + '15'}}>
                    <div style={{...styles.statNumber, color: config.color}}>{count}</div>
                    <div style={styles.statLabel}>{config.label}</div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <style>{`
        * {
          box-sizing: border-box;
        }

        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: translateY(-10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes slideIn {
          from {
            opacity: 0;
            transform: translateX(-20px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }

        .animate-fadeIn {
          animation: fadeIn 0.3s ease-out;
        }

        .animate-slideIn {
          animation: slideIn 0.3s ease-out;
          animation-fill-mode: both;
        }

        button {
          cursor: pointer;
          border: none;
          outline: none;
          font-family: inherit;
        }

        button:hover {
          opacity: 0.9;
        }

        input, textarea {
          font-family: inherit;
        }

        input:focus, textarea:focus {
          outline: 2px solid #6366f1;
          outline-offset: 2px;
        }
      `}</style>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  authContainer: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    padding: '20px'
  },
  authBox: {
    backgroundColor: 'white',
    borderRadius: '16px',
    padding: '40px',
    maxWidth: '400px',
    width: '100%',
    boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)'
  },
  authTitle: {
    fontSize: '32px',
    fontWeight: 'bold',
    textAlign: 'center',
    margin: '0 0 8px 0',
    color: '#1f2937'
  },
  authSubtitle: {
    textAlign: 'center',
    color: '#6b7280',
    marginBottom: '24px'
  },
  authForm: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px'
  },
  authInput: {
    padding: '12px 16px',
    border: '2px solid #e5e7eb',
    borderRadius: '8px',
    fontSize: '16px'
  },
  authButton: {
    padding: '12px',
    backgroundColor: '#6366f1',
    color: 'white',
    borderRadius: '8px',
    fontSize: '16px',
    fontWeight: '600',
    marginTop: '8px'
  },
  authSwitchButton: {
    padding: '8px',
    backgroundColor: 'transparent',
    color: '#6366f1',
    fontSize: '14px',
    textDecoration: 'underline'
  },
  demoNote: {
    marginTop: '20px',
    padding: '12px',
    backgroundColor: '#fef3c7',
    borderRadius: '8px',
    fontSize: '14px',
    textAlign: 'center',
    color: '#92400e'
  },
  error: {
    padding: '12px',
    backgroundColor: '#fee2e2',
    borderRadius: '8px',
    marginBottom: '16px',
    fontSize: '14px',
    textAlign: 'center'
  },
  errorBanner: {
    padding: '12px 16px',
    backgroundColor: '#fee2e2',
    color: '#991b1b',
    borderRadius: '8px',
    marginBottom: '16px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  errorClose: {
    backgroundColor: 'transparent',
    color: '#991b1b',
    fontSize: '24px',
    padding: '0 8px'
  },
  container: {
    minHeight: '100vh',
    background: 'linear-gradient(135deg, #e0e7ff 0%, #ffffff 50%, #f3e8ff 100%)',
    padding: '32px 16px',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
  },
  content: {
    maxWidth: '900px',
    margin: '0 auto'
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '32px'
  },
  title: {
    fontSize: '36px',
    fontWeight: 'bold',
    color: '#1f2937',
    margin: '0 0 4px 0'
  },
  subtitle: {
    fontSize: '14px',
    color: '#6b7280',
    margin: 0
  },
  logoutButton: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 20px',
    backgroundColor: '#ef4444',
    color: 'white',
    borderRadius: '8px',
    fontSize: '14px',
    fontWeight: '500'
  },
  controls: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '24px',
    flexWrap: 'wrap',
    gap: '16px'
  },
  addButton: {
    backgroundColor: '#6366f1',
    color: 'white',
    padding: '12px 24px',
    borderRadius: '8px',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '16px',
    fontWeight: '500',
    boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
    transition: 'all 0.2s'
  },
  cancelButton: {
    backgroundColor: '#ef4444'
  },
  buttonText: {
    display: 'inline-block'
  },
  filters: {
    display: 'flex',
    gap: '8px',
    flexWrap: 'wrap'
  },
  filterButton: {
    padding: '8px 16px',
    borderRadius: '8px',
    fontSize: '14px',
    backgroundColor: 'white',
    color: '#374151',
    border: '1px solid #e5e7eb',
    transition: 'all 0.2s'
  },
  filterButtonActive: {
    backgroundColor: '#6366f1',
    color: 'white',
    boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)'
  },
  form: {
    backgroundColor: 'white',
    borderRadius: '12px',
    padding: '24px',
    marginBottom: '24px',
    boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
    border: '1px solid #e0e7ff'
  },
  formGroup: {
    marginBottom: '16px'
  },
  label: {
    display: 'block',
    color: '#374151',
    fontWeight: '600',
    marginBottom: '8px',
    fontSize: '14px'
  },
  input: {
    width: '100%',
    padding: '12px 16px',
    border: '1px solid #d1d5db',
    borderRadius: '8px',
    fontSize: '16px',
    transition: 'all 0.2s'
  },
  textarea: {
    width: '100%',
    padding: '12px 16px',
    border: '1px solid #d1d5db',
    borderRadius: '8px',
    fontSize: '16px',
    resize: 'none',
    transition: 'all 0.2s'
  },
  submitButton: {
    width: '100%',
    backgroundColor: '#6366f1',
    color: 'white',
    padding: '12px',
    borderRadius: '8px',
    fontSize: '16px',
    fontWeight: '600',
    boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)',
    transition: 'all 0.2s'
  },
  tasksList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px'
  },
  emptyState: {
    textAlign: 'center',
    padding: '48px 0',
    backgroundColor: 'white',
    borderRadius: '12px',
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)'
  },
  emptyText: {
    color: '#6b7280',
    fontSize: '18px',
    margin: 0
  },
  taskCard: {
    backgroundColor: 'white',
    borderRadius: '12px',
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
    border: '1px solid #f3f4f6',
    transition: 'all 0.3s',
    overflow: 'hidden'
  },
  taskContent: {
    padding: '24px'
  },
  taskHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: '12px'
  },
  taskInfo: {
    flex: 1
  },
  taskTitle: {
    fontSize: '20px',
    fontWeight: 'bold',
    color: '#1f2937',
    margin: '0 0 8px 0'
  },
  taskDescription: {
    color: '#6b7280',
    margin: '0 0 8px 0',
    lineHeight: '1.5'
  },
  taskDate: {
    fontSize: '12px',
    color: '#9ca3af',
    margin: 0
  },
  taskActions: {
    display: 'flex',
    gap: '8px',
    marginLeft: '16px'
  },
  iconButton: {
    padding: '8px',
    color: '#6b7280',
    backgroundColor: 'transparent',
    borderRadius: '8px',
    transition: 'all 0.2s',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  deleteButton: {
    color: '#ef4444'
  },
  statusButtons: {
    display: 'flex',
    gap: '8px',
    flexWrap: 'wrap'
  },
  statusButton: {
    padding: '8px 16px',
    borderRadius: '8px',
    fontSize: '14px',
    fontWeight: '500',
    transition: 'all 0.2s',
    display: 'flex',
    alignItems: 'center'
  },
  editInput: {
    width: '100%',
    padding: '8px 12px',
    border: '1px solid #d1d5db',
    borderRadius: '8px',
    fontSize: '16px',
    marginBottom: '12px'
  },
  editTextarea: {
    width: '100%',
    padding: '8px 12px',
    border: '1px solid #d1d5db',
    borderRadius: '8px',
    fontSize: '16px',
    resize: 'none'
  },
  stats: {
    marginTop: '32px',
    backgroundColor: 'white',
    borderRadius: '12px',
    padding: '24px',
    boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
    border: '1px solid #f3f4f6'
  },
  statsTitle: {
    fontSize: '18px',
    fontWeight: 'bold',
    color: '#1f2937',
    margin: '0 0 16px 0'
  },
  statsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
    gap: '16px'
  },
  statCard: {
    textAlign: 'center',
    padding: '16px',
    backgroundColor: '#f9fafb',
    borderRadius: '8px'
  },
  statNumber: {
    fontSize: '24px',
    fontWeight: 'bold',
    color: '#1f2937'
  },
  statLabel: {
    fontSize: '14px',
    color: '#6b7280',
    marginTop: '4px'
  }
};