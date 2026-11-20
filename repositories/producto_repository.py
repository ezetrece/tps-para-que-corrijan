import sqlite3
from typing import Optional
from database import get_connection
from schema.movimiento_schema import ProductoCreate, ProductoUpdate


class ProductoRepository:
    def _mapear_producto(self, row: sqlite3.Row) -> dict:
        data = dict(row)
        data["alerta_bajo_stock"] = data["stock_actual"] <= data["stock_minimo"]
        return data

    def autenticar_usuario(self, username: str, password: str) -> Optional[dict]:
        conn = get_connection()
        try:
            cursor = conn.cursor()
            cursor.execute(
                """
                SELECT id, username, nombre, rol
                FROM usuarios
                WHERE username = ? AND password = ?
                """,
                (username.strip(), password),
            )
            row = cursor.fetchone()
            return dict(row) if row else None
        finally:
            conn.close()

    def listar_productos(
        self, buscar: str = "", categoria: str = "", solo_alertas: bool = False
    ) -> list[dict]:
        conn = get_connection()
        try:
            cursor = conn.cursor()
            query = """
                SELECT id, codigo, nombre, categoria, precio, stock_actual, stock_minimo
                FROM productos
                WHERE activo = 1
            """
            params: list = []

            if buscar.strip():
                query += " AND (UPPER(codigo) LIKE ? OR UPPER(nombre) LIKE ?)"
                termino = f"%{buscar.strip().upper()}%"
                params.extend([termino, termino])

            if categoria.strip() and categoria.strip().lower() != "todas":
                query += " AND categoria = ?"
                params.append(categoria.strip())

            if solo_alertas:
                query += " AND stock_actual <= stock_minimo"

            query += " ORDER BY id DESC"
            cursor.execute(query, params)
            return [self._mapear_producto(row) for row in cursor.fetchall()]
        finally:
            conn.close()

    def obtener_por_codigo(
        self, codigo: str, solo_activos: bool = True
    ) -> Optional[dict]:
        conn = get_connection()
        try:
            cursor = conn.cursor()
            query = """
                SELECT id, codigo, nombre, categoria, precio, stock_actual, stock_minimo, activo
                FROM productos
                WHERE UPPER(codigo) = ?
            """
            if solo_activos:
                query += " AND activo = 1"

            cursor.execute(query, (codigo.strip().upper(),))
            row = cursor.fetchone()
            return self._mapear_producto(row) if row else None
        finally:
            conn.close()

    def crear_producto(self, datos: ProductoCreate) -> dict:
        conn = get_connection()
        try:
            cursor = conn.cursor()
            codigo_limpio = datos.codigo.strip().upper()
            cursor.execute(
                """
                INSERT INTO productos (codigo, nombre, categoria, precio, stock_actual, stock_minimo, activo)
                VALUES (?, ?, ?, ?, ?, ?, 1)
                """,
                (
                    codigo_limpio,
                    datos.nombre.strip(),
                    datos.categoria.strip(),
                    datos.precio,
                    datos.stock_actual,
                    datos.stock_minimo,
                ),
            )
            conn.commit()
        finally:
            conn.close()

        return self.obtener_por_codigo(datos.codigo)  # type: ignore

    def actualizar_producto(self, codigo: str, datos: ProductoUpdate) -> Optional[dict]:
        conn = get_connection()
        try:
            cursor = conn.cursor()
            cursor.execute(
                """
                UPDATE productos
                SET nombre = ?, categoria = ?, precio = ?, stock_minimo = ?
                WHERE UPPER(codigo) = ? AND activo = 1
                """,
                (
                    datos.nombre.strip(),
                    datos.categoria.strip(),
                    datos.precio,
                    datos.stock_minimo,
                    codigo.strip().upper(),
                ),
            )
            conn.commit()
        finally:
            conn.close()

        return self.obtener_por_codigo(codigo)

    def desactivar_producto(self, codigo: str) -> bool:
        conn = get_connection()
        try:
            cursor = conn.cursor()
            cursor.execute(
                "UPDATE productos SET activo = 0 WHERE UPPER(codigo) = ? AND activo = 1",
                (codigo.strip().upper(),),
            )
            conn.commit()
            return cursor.rowcount > 0
        finally:
            conn.close()

    def registrar_movimiento_atomico(
        self,
        producto_id: int,
        nuevo_stock: int,
        usuario_nombre: str,
        tipo: str,
        cantidad: int,
        motivo: str,
        fecha_hora: str,
    ) -> None:
        conn = get_connection()
        try:
            cursor = conn.cursor()
            cursor.execute(
                "UPDATE productos SET stock_actual = ? WHERE id = ?",
                (nuevo_stock, producto_id),
            )
            cursor.execute(
                """
                INSERT INTO movimientos (producto_id, usuario_nombre, tipo, cantidad, motivo, fecha_hora)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    producto_id,
                    usuario_nombre.strip(),
                    tipo,
                    cantidad,
                    motivo.strip(),
                    fecha_hora,
                ),
            )
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def listar_movimientos(self, codigo_producto: str = "") -> list[dict]:
        conn = get_connection()
        try:
            cursor = conn.cursor()
            query = """
                SELECT
                    m.id,
                    p.codigo AS producto_codigo,
                    p.nombre AS producto_nombre,
                    m.usuario_nombre,
                    m.tipo,
                    m.cantidad,
                    m.motivo,
                    m.fecha_hora
                FROM movimientos m
                INNER JOIN productos p ON p.id = m.producto_id
            """
            params: list = []
            if codigo_producto.strip():
                query += " WHERE UPPER(p.codigo) = ?"
                params.append(codigo_producto.strip().upper())

            query += " ORDER BY m.id DESC LIMIT 100"
            cursor.execute(query, params)
            return [dict(row) for row in cursor.fetchall()]
        finally:
            conn.close()

    def obtener_resumen_dashboard(self) -> dict:
        conn = get_connection()
        try:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT
                    COUNT(*) AS total_productos,
                    COALESCE(SUM(stock_actual), 0) AS unidades_totales,
                    COALESCE(SUM(precio * stock_actual), 0) AS valor_inventario,
                    COALESCE(SUM(CASE WHEN stock_actual <= stock_minimo THEN 1 ELSE 0 END), 0) AS productos_en_alerta
                FROM productos
                WHERE activo = 1
            """)
            resumen = dict(cursor.fetchone())

            cursor.execute("SELECT COUNT(*) AS total_movimientos FROM movimientos")
            resumen["total_movimientos"] = cursor.fetchone()["total_movimientos"]
            return resumen
        finally:
            conn.close()