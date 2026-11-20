from datetime import datetime
from fastapi import HTTPException
from repositories.producto_repository import ProductoRepository
from schema.movimiento_schema import (
    LoginRequest,
    MovimientoRequest,
    ProductoCreate,
    ProductoUpdate,
)


class MovimientoService:
    def __init__(self, repository: ProductoRepository) -> None:
        self.repository = repository

    def _verificar_admin(self, rol: str) -> None:
        if rol != "admin":
            raise HTTPException(
                status_code=403,
                detail="Acceso denegado: solo el rol Administrador puede realizar esta operación.",
            )

    def login(self, datos: LoginRequest) -> dict:
        usuario = self.repository.autenticar_usuario(datos.username, datos.password)
        if not usuario:
            raise HTTPException(
                status_code=401,
                detail="Usuario o contraseña incorrectos.",
            )
        return usuario

    def obtener_dashboard(self) -> dict:
        return self.repository.obtener_resumen_dashboard()

    def listar_productos(
        self, buscar: str = "", categoria: str = "", solo_alertas: bool = False
    ) -> list[dict]:
        return self.repository.listar_productos(buscar, categoria, solo_alertas)

    def crear_producto(self, datos: ProductoCreate, rol: str) -> dict:
        self._verificar_admin(rol)
        existente = self.repository.obtener_por_codigo(
            datos.codigo, solo_activos=False
        )
        if existente:
            raise HTTPException(
                status_code=409,
                detail=f"Ya existe un producto registrado con el código '{datos.codigo.upper()}'.",
            )
        return self.repository.crear_producto(datos)

    def actualizar_producto(
        self, codigo: str, datos: ProductoUpdate, rol: str
    ) -> dict:
        self._verificar_admin(rol)
        actualizado = self.repository.actualizar_producto(codigo, datos)
        if not actualizado:
            raise HTTPException(
                status_code=404,
                detail=f"No se encontró el producto activo '{codigo.upper()}'.",
            )
        return actualizado

    def desactivar_producto(self, codigo: str, rol: str) -> dict:
        self._verificar_admin(rol)
        eliminado = self.repository.desactivar_producto(codigo)
        if not eliminado:
            raise HTTPException(
                status_code=404,
                detail=f"No se encontró el producto activo '{codigo.upper()}'.",
            )
        return {"mensaje": f"Producto '{codigo.upper()}' dado de baja correctamente."}

    def registrar_movimiento(
        self, codigo: str, datos: MovimientoRequest
    ) -> dict:
        producto = self.repository.obtener_por_codigo(codigo, solo_activos=True)
        if not producto:
            raise HTTPException(
                status_code=404,
                detail=f"Producto '{codigo.upper()}' no encontrado.",
            )

        stock_actual = producto["stock_actual"]
        if datos.tipo == "entrada":
            nuevo_stock = stock_actual + datos.cantidad
        else:
            if datos.cantidad > stock_actual:
                raise HTTPException(
                    status_code=400,
                    detail=f"Stock insuficiente. Disponible: {stock_actual} unidades.",
                )
            nuevo_stock = stock_actual - datos.cantidad

        ahora = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        self.repository.registrar_movimiento_atomico(
            producto_id=producto["id"],
            nuevo_stock=nuevo_stock,
            usuario_nombre=datos.usuario_nombre,
            tipo=datos.tipo,
            cantidad=datos.cantidad,
            motivo=datos.motivo,
            fecha_hora=ahora,
        )

        producto_actualizado = self.repository.obtener_por_codigo(codigo)
        return {
            "mensaje": "Movimiento registrado con éxito.",
            "producto": producto_actualizado,
        }

    def listar_movimientos(self, codigo_producto: str = "") -> list[dict]:
        return self.repository.listar_movimientos(codigo_producto)