import sqlite3
from datetime import datetime

DB_PATH = "stock_backend.db"


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, timeout=10.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def inicializar_db() -> None:
    conn = get_connection()
    try:
        cursor = conn.cursor()

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS usuarios (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                nombre TEXT NOT NULL,
                rol TEXT NOT NULL CHECK(rol IN ('admin', 'operador'))
            )
        """)

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS productos (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                codigo TEXT UNIQUE NOT NULL,
                nombre TEXT NOT NULL,
                categoria TEXT NOT NULL,
                precio REAL NOT NULL CHECK(precio >= 0),
                stock_actual INTEGER NOT NULL CHECK(stock_actual >= 0),
                stock_minimo INTEGER NOT NULL CHECK(stock_minimo >= 0),
                activo INTEGER NOT NULL DEFAULT 1
            )
        """)

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS movimientos (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                producto_id INTEGER NOT NULL,
                usuario_nombre TEXT NOT NULL,
                tipo TEXT NOT NULL CHECK(tipo IN ('entrada', 'salida')),
                cantidad INTEGER NOT NULL CHECK(cantidad > 0),
                motivo TEXT NOT NULL,
                fecha_hora TEXT NOT NULL,
                FOREIGN KEY (producto_id) REFERENCES productos(id)
            )
        """)

        # Cargar usuarios iniciales si no existen
        cursor.execute("SELECT COUNT(*) FROM usuarios")
        if cursor.fetchone()[0] == 0:
            cursor.executemany(
                "INSERT INTO usuarios (username, password, nombre, rol) VALUES (?, ?, ?, ?)",
                [
                    ("admin", "admin123", "Administrador General", "admin"),
                    ("vendedor", "ventas123", "Operador de Depósito", "operador"),
                ],
            )

        # Cargar productos iniciales si no existen
        cursor.execute("SELECT COUNT(*) FROM productos")
        if cursor.fetchone()[0] == 0:
            productos_iniciales = [
                ("PROD01", "Teclado Mecánico RGB", "Periféricos", 45000.0, 15, 5),
                ("PROD02", "Mouse Inalámbrico Pro", "Periféricos", 22000.0, 4, 6),
                ("PROD03", "Monitor LED 24 Pulgadas", "Pantallas", 185000.0, 8, 3),
                ("PROD04", "Cable HDMI 2.1 Trenzado", "Accesorios", 8500.0, 2, 10),
            ]
            cursor.executemany(
                """
                INSERT INTO productos (codigo, nombre, categoria, precio, stock_actual, stock_minimo)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                productos_iniciales,
            )

            ahora = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            cursor.execute(
                """
                INSERT INTO movimientos (producto_id, usuario_nombre, tipo, cantidad, motivo, fecha_hora)
                VALUES (1, 'Administrador General', 'entrada', 15, 'Carga inicial de inventario', ?)
                """,
                (ahora,),
            )

        conn.commit()
    finally:
        conn.close()