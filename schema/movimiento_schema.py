from typing import Literal
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1)
    password: str = Field(..., min_length=1)


class UsuarioResponse(BaseModel):
    id: int
    username: str
    nombre: str
    rol: Literal["admin", "operador"]


class ProductoCreate(BaseModel):
    codigo: str = Field(..., min_length=2, max_length=20)
    nombre: str = Field(..., min_length=2, max_length=100)
    categoria: str = Field(..., min_length=2, max_length=50)
    precio: float = Field(..., ge=0)
    stock_actual: int = Field(..., ge=0)
    stock_minimo: int = Field(..., ge=0)


class ProductoUpdate(BaseModel):
    nombre: str = Field(..., min_length=2, max_length=100)
    categoria: str = Field(..., min_length=2, max_length=50)
    precio: float = Field(..., ge=0)
    stock_minimo: int = Field(..., ge=0)


class ProductoResponse(BaseModel):
    id: int
    codigo: str
    nombre: str
    categoria: str
    precio: float
    stock_actual: int
    stock_minimo: int
    alerta_bajo_stock: bool


class MovimientoRequest(BaseModel):
    tipo: Literal["entrada", "salida"]
    cantidad: int = Field(..., gt=0)
    motivo: str = Field(..., min_length=2, max_length=150)
    usuario_nombre: str = Field(default="Administrador General", min_length=2)


class MovimientoResponse(BaseModel):
    id: int
    producto_codigo: str
    producto_nombre: str
    usuario_nombre: str
    tipo: Literal["entrada", "salida"]
    cantidad: int
    motivo: str
    fecha_hora: str