"""Auth router — register kitchen+owner, login (email OR phone + kitchen name)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import Kitchen, User
from ..schemas import KitchenOut, LoginRequest, RegisterRequest, StaffCreate, TokenResponse, UserOut
from ..security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=TokenResponse, status_code=201)
def register(req: RegisterRequest, db: Session = Depends(get_db)):
    kitchen = Kitchen(name=req.kitchen_name.strip(), buffer_pct=0.10, operating_days="0,1,2,3,4,5", currency="Rp")
    db.add(kitchen)
    db.flush()
    user = User(
        kitchen_id=kitchen.id, name=req.name or req.kitchen_name, email=(req.email or None),
        phone=(req.phone or None), password_hash=hash_password(req.password), role="owner",
    )
    db.add(user)
    db.flush()
    kitchen.owner_id = user.id
    db.commit()
    db.refresh(user)
    token = create_access_token(user.id, {"role": user.role, "kitchen_id": user.kitchen_id})
    return TokenResponse(access_token=token, user_id=user.id, kitchen_id=user.kitchen_id, role=user.role)


@router.post("/login", response_model=TokenResponse)
def login(req: LoginRequest, db: Session = Depends(get_db)):
    q = select(User)
    conds = []
    if req.email:
        conds.append(User.email == req.email)
    if req.phone:
        conds.append(User.phone == req.phone)
    if conds:
        q = q.where(or_(*conds))
    if req.kitchen_name:
        q = q.join(Kitchen, User.kitchen_id == Kitchen.id).where(Kitchen.name.ilike(req.kitchen_name.strip()))
    user = db.scalar(q)
    if user is None or not verify_password(req.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")
    token = create_access_token(user.id, {"role": user.role, "kitchen_id": user.kitchen_id})
    return TokenResponse(access_token=token, user_id=user.id, kitchen_id=user.kitchen_id, role=user.role)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user


@router.get("/kitchen", response_model=KitchenOut)
def my_kitchen(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.kitchen_id is None:
        raise HTTPException(status_code=400, detail="No kitchen")
    k = db.get(Kitchen, user.kitchen_id)
    return k


@router.post("/staff", response_model=UserOut, status_code=201)
def add_staff(req: StaffCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.kitchen_id is None:
        raise HTTPException(status_code=400, detail="No kitchen")
    if req.role not in ("owner", "kitchen_lead", "admin"):
        raise HTTPException(status_code=400, detail="Invalid role")
    if user.role not in ("owner", "admin"):
        raise HTTPException(status_code=403, detail="Only owner/admin can add staff")
    new = User(kitchen_id=user.kitchen_id, name=req.name, email=req.email, phone=req.phone,
               password_hash=hash_password(req.password), role=req.role)
    db.add(new)
    db.commit()
    db.refresh(new)
    return new
