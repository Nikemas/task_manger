# Структура проекта:
# task-manager/
# ├── backend/
# │   ├── app/
# │   │   ├── __init__.py
# │   │   ├── main.py
# │   │   ├── models.py
# │   │   ├── schemas.py
# │   │   ├── database.py
# │   │   ├── crud.py
# │   │   └── auth.py
# │   ├── tests/
# │   │   ├── __init__.py
# │   │   └── test_tasks.py
# │   ├── alembic/
# │   ├── .env
# │   ├── requirements.txt
# │   └── Dockerfile
# └── frontend/ (React app)

# ============================================
# backend/requirements.txt
# ============================================
"""
fastapi==0.104.1
uvicorn[standard]==0.24.0
sqlalchemy==2.0.23
alembic==1.12.1
pydantic==2.5.0
pydantic-settings==2.1.0
python-jose[cryptography]==3.3.0
passlib[bcrypt]==1.7.4
python-multipart==0.0.6
pytest==7.4.3
pytest-asyncio==0.21.1
httpx==0.25.1
python-dotenv==1.0.0
"""

# ============================================
# backend/.env
# ============================================
"""
DATABASE_URL=sqlite:///./tasks.db
SECRET_KEY=your-secret-key-change-this-in-production
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30
"""

# ============================================
# backend/app/database.py
# ============================================
from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from dotenv import load_dotenv
import os

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./tasks.db")

engine = create_engine(
    DATABASE_URL, connect_args={"check_same_thread": False}
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# ============================================
# backend/app/models.py
# ============================================
from sqlalchemy import Column, Integer, String, DateTime, Enum
from datetime import datetime
import enum
from .database import Base

class TaskStatus(str, enum.Enum):
    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    DONE = "done"

class Task(Base):
    __tablename__ = "tasks"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False, index=True)
    description = Column(String, nullable=True)
    status = Column(Enum(TaskStatus), default=TaskStatus.PENDING)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

# ============================================
# backend/app/schemas.py
# ============================================
from pydantic import BaseModel, Field
from datetime import datetime
from typing import Optional
from .models import TaskStatus

# Task Schemas
class TaskBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = None
    status: TaskStatus = TaskStatus.PENDING

class TaskCreate(TaskBase):
    pass

class TaskUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=200)
    description: Optional[str] = None
    status: Optional[TaskStatus] = None

class TaskResponse(TaskBase):
    id: int
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True

# User Schemas
class UserCreate(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    password: str = Field(..., min_length=6)

class UserResponse(BaseModel):
    id: int
    username: str
    created_at: datetime

    class Config:
        from_attributes = True

class Token(BaseModel):
    access_token: str
    token_type: str

class TokenData(BaseModel):
    username: Optional[str] = None

# ============================================
# backend/app/auth.py
# ============================================
from datetime import datetime, timedelta
from typing import Optional
from jose import JWTError, jwt
from passlib.context import CryptContext
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from .database import get_db
from .models import User
from .schemas import TokenData
import os

SECRET_KEY = os.getenv("SECRET_KEY", "your-secret-key")
ALGORITHM = os.getenv("ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30"))

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer()

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)

def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=15)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

def get_user_by_username(db: Session, username: str):
    return db.query(User).filter(User.username == username).first()

def authenticate_user(db: Session, username: str, password: str):
    user = get_user_by_username(db, username)
    if not user:
        return False
    if not verify_password(password, user.hashed_password):
        return False
    return user

async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        token = credentials.credentials
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            raise credentials_exception
        token_data = TokenData(username=username)
    except JWTError:
        raise credentials_exception
    
    user = get_user_by_username(db, username=token_data.username)
    if user is None:
        raise credentials_exception
    return user

# ============================================
# backend/app/crud.py
# ============================================
from sqlalchemy.orm import Session
from typing import List, Optional
from .models import Task, TaskStatus, User
from .schemas import TaskCreate, TaskUpdate, UserCreate
from .auth import get_password_hash

# Task CRUD
def create_task(db: Session, task: TaskCreate) -> Task:
    db_task = Task(**task.dict())
    db.add(db_task)
    db.commit()
    db.refresh(db_task)
    return db_task

def get_tasks(
    db: Session, 
    status: Optional[TaskStatus] = None,
    skip: int = 0,
    limit: int = 100
) -> List[Task]:
    query = db.query(Task)
    if status:
        query = query.filter(Task.status == status)
    return query.offset(skip).limit(limit).all()

def get_task(db: Session, task_id: int) -> Optional[Task]:
    return db.query(Task).filter(Task.id == task_id).first()

def update_task(db: Session, task_id: int, task_update: TaskUpdate) -> Optional[Task]:
    db_task = get_task(db, task_id)
    if not db_task:
        return None
    
    update_data = task_update.dict(exclude_unset=True)
    for field, value in update_data.items():
        setattr(db_task, field, value)
    
    db.commit()
    db.refresh(db_task)
    return db_task

def delete_task(db: Session, task_id: int) -> bool:
    db_task = get_task(db, task_id)
    if not db_task:
        return False
    db.delete(db_task)
    db.commit()
    return True

# User CRUD
def create_user(db: Session, user: UserCreate) -> User:
    hashed_password = get_password_hash(user.password)
    db_user = User(username=user.username, hashed_password=hashed_password)
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user

# ============================================
# backend/app/main.py
# ============================================
from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import timedelta

from . import models, schemas, crud
from .database import engine, get_db
from .models import TaskStatus, User
from .auth import (
    authenticate_user, 
    create_access_token, 
    get_current_user,
    ACCESS_TOKEN_EXPIRE_MINUTES
)

# Create tables
models.Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Task Manager API",
    description="REST API для управления задачами с аутентификацией",
    version="1.0.0"
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ============================================
# Authentication Endpoints
# ============================================

@app.post("/api/auth/register", response_model=schemas.UserResponse, status_code=status.HTTP_201_CREATED)
def register(user: schemas.UserCreate, db: Session = Depends(get_db)):
    """Регистрация нового пользователя"""
    db_user = crud.get_user_by_username(db, username=user.username)
    if db_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already registered"
        )
    return crud.create_user(db=db, user=user)

@app.post("/api/auth/login", response_model=schemas.Token)
def login(
    credentials: HTTPBasicCredentials = Depends(HTTPBasic()),
    db: Session = Depends(get_db)
):
    """Вход в систему и получение токена"""
    user = authenticate_user(db, credentials.username, credentials.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user.username}, expires_delta=access_token_expires
    )
    return {"access_token": access_token, "token_type": "bearer"}

# ============================================
# Task Endpoints
# ============================================

@app.post("/api/tasks", response_model=schemas.TaskResponse, status_code=status.HTTP_201_CREATED)
def create_task(
    task: schemas.TaskCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Создание новой задачи"""
    return crud.create_task(db=db, task=task)

@app.get("/api/tasks", response_model=List[schemas.TaskResponse])
def get_tasks(
    status: Optional[TaskStatus] = None,
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Получение списка задач с фильтрацией по статусу"""
    return crud.get_tasks(db=db, status=status, skip=skip, limit=limit)

@app.get("/api/tasks/{task_id}", response_model=schemas.TaskResponse)
def get_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Получение задачи по ID"""
    task = crud.get_task(db=db, task_id=task_id)
    if not task:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found"
        )
    return task

@app.put("/api/tasks/{task_id}", response_model=schemas.TaskResponse)
def update_task(
    task_id: int,
    task_update: schemas.TaskUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Обновление задачи"""
    task = crud.update_task(db=db, task_id=task_id, task_update=task_update)
    if not task:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found"
        )
    return task

@app.delete("/api/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Удаление задачи"""
    if not crud.delete_task(db=db, task_id=task_id):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found"
        )
    return None

@app.get("/")
def root():
    """Корневой эндпоинт"""
    return {
        "message": "Task Manager API",
        "docs": "/docs",
        "version": "1.0.0"
    }

# ============================================
# backend/tests/test_tasks.py
# ============================================
"""
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.main import app
from app.database import Base, get_db
from app.auth import create_access_token

SQLALCHEMY_DATABASE_URL = "sqlite:///./test.db"
engine = create_engine(SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base.metadata.create_all(bind=engine)

def override_get_db():
    try:
        db = TestingSessionLocal()
        yield db
    finally:
        db.close()

app.dependency_overrides[get_db] = override_get_db
client = TestClient(app)

@pytest.fixture
def auth_token():
    # Создаём тестового пользователя
    response = client.post(
        "/api/auth/register",
        json={"username": "testuser", "password": "testpass123"}
    )
    # Получаем токен
    token = create_access_token(data={"sub": "testuser"})
    return f"Bearer {token}"

def test_create_task(auth_token):
    response = client.post(
        "/api/tasks",
        json={
            "title": "Test Task",
            "description": "Test Description",
            "status": "pending"
        },
        headers={"Authorization": auth_token}
    )
    assert response.status_code == 201
    data = response.json()
    assert data["title"] == "Test Task"
    assert data["description"] == "Test Description"
    assert data["status"] == "pending"
    assert "id" in data
    assert "created_at" in data

def test_get_tasks(auth_token):
    response = client.get("/api/tasks", headers={"Authorization": auth_token})
    assert response.status_code == 200
    assert isinstance(response.json(), list)

def test_get_task_by_id(auth_token):
    # Создаём задачу
    create_response = client.post(
        "/api/tasks",
        json={"title": "Test Task 2", "status": "pending"},
        headers={"Authorization": auth_token}
    )
    task_id = create_response.json()["id"]
    
    # Получаем задачу
    response = client.get(f"/api/tasks/{task_id}", headers={"Authorization": auth_token})
    assert response.status_code == 200
    assert response.json()["id"] == task_id

def test_update_task(auth_token):
    # Создаём задачу
    create_response = client.post(
        "/api/tasks",
        json={"title": "Old Title", "status": "pending"},
        headers={"Authorization": auth_token}
    )
    task_id = create_response.json()["id"]
    
    # Обновляем задачу
    response = client.put(
        f"/api/tasks/{task_id}",
        json={"title": "New Title", "status": "done"},
        headers={"Authorization": auth_token}
    )
    assert response.status_code == 200
    data = response.json()
    assert data["title"] == "New Title"
    assert data["status"] == "done"

def test_delete_task(auth_token):
    # Создаём задачу
    create_response = client.post(
        "/api/tasks",
        json={"title": "Task to Delete", "status": "pending"},
        headers={"Authorization": auth_token}
    )
    task_id = create_response.json()["id"]
    
    # Удаляем задачу
    response = client.delete(f"/api/tasks/{task_id}", headers={"Authorization": auth_token})
    assert response.status_code == 204
    
    # Проверяем, что задача удалена
    get_response = client.get(f"/api/tasks/{task_id}", headers={"Authorization": auth_token})
    assert get_response.status_code == 404

def test_filter_tasks_by_status(auth_token):
    # Создаём задачи с разными статусами
    client.post(
        "/api/tasks",
        json={"title": "Pending Task", "status": "pending"},
        headers={"Authorization": auth_token}
    )
    client.post(
        "/api/tasks",
        json={"title": "Done Task", "status": "done"},
        headers={"Authorization": auth_token}
    )
    
    # Фильтруем по статусу
    response = client.get("/api/tasks?status=done", headers={"Authorization": auth_token})
    assert response.status_code == 200
    tasks = response.json()
    assert all(task["status"] == "done" for task in tasks)
"""

# ============================================
# backend/Dockerfile
# ============================================
"""
FROM python:3.11-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"]
"""

# ============================================
# docker-compose.yml (в корне проекта)
# ============================================
"""
version: '3.8'

services:
  backend:
    build: ./backend
    ports:
      - "8000:8000"
    volumes:
      - ./backend:/app
    environment:
      - DATABASE_URL=sqlite:///./tasks.db
      - SECRET_KEY=your-secret-key-change-in-production
    command: uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

  frontend:
    build: ./frontend
    ports:
      - "3000:3000"
    volumes:
      - ./frontend:/app
      - /app/node_modules
    depends_on:
      - backend
"""

# ============================================
# Инструкции по запуску
# ============================================
"""
1. Установка зависимостей:
   cd backend
   pip install -r requirements.txt

2. Запуск сервера:
   uvicorn app.main:app --reload

3. API будет доступен на: http://localhost:8000
   Swagger документация: http://localhost:8000/docs

4. Запуск тестов:
   pytest tests/

5. Docker запуск:
   docker-compose up --build

6. Создание миграций (Alembic):
   alembic init alembic
   alembic revision --autogenerate -m "Initial migration"
   alembic upgrade head
"""