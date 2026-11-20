from fastapi import APIRouter, Header
from repositories.producto_repository import ProductoRepository
from schema.movimiento_schema import (
    LoginRequest,
    MovimientoRequest,
    MovimientoResponse,
    ProductoCreate,
    ProductoResponse,
    ProductoUpdate,
    UsuarioResponse,
)
from services.movimiento_services import MovimientoService

router = APIRouter(prefix="/api", tags=["Gestor de Stock"])

repository = ProductoRepository()
service = MovimientoService(repository)


@router.post("/auth/login", response_model=UsuarioResponse)
def login(datos: LoginRequest):
    return service.login(datos)


@router.get("/dashboard/resumen")
def obtener_resumen():
    return service.obtener_dashboard()


@router.get("/productos", response_model=list[ProductoResponse])
def listar_productos(
    buscar: str = "", categoria: str = "", solo_alertas: bool = False
):
    return service.listar_productos(buscar, categoria, solo_alertas)


@router.post("/productos", response_model=ProductoResponse, status_code=201)
def crear_producto(
    datos: ProductoCreate,
    x_user_role: str = Header(default="operador"),
):
    return service.crear_producto(datos, x_user_role)


@router.put("/productos/{codigo}", response_model=ProductoResponse)
def actualizar_producto(
    codigo: str,
    datos: ProductoUpdate,
    x_user_role: str = Header(default="operador"),
):
    return service.actualizar_producto(codigo, datos, x_user_role)


@router.patch("/productos/{codigo}/desactivar")
def desactivar_producto(
    codigo: str,
    x_user_role: str = Header(default="operador"),
):
    return service.desactivar_producto(codigo, x_user_role)


@router.post("/productos/{codigo}/movimientos")
def registrar_movimiento(codigo: str, datos: MovimientoRequest):
    return service.registrar_movimiento(codigo, datos)


@router.get("/movimientos", response_model=list[MovimientoResponse])
def listar_movimientos(codigo_producto: str = ""):
    return service.listar_movimientos(codigo_producto)