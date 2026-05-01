from flask import Flask, jsonify, request, render_template
from sqlalchemy import create_engine, Column, Integer, String, Float, DateTime, ForeignKey
from sqlalchemy.orm import declarative_base, sessionmaker, relationship
from datetime import datetime
from dotenv import load_dotenv
import os

load_dotenv()

app = Flask(__name__)

DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    raise RuntimeError("DATABASE_URL is missing. Please add it in your .env file.")

if DATABASE_URL.startswith("mysql://"):
    DATABASE_URL = DATABASE_URL.replace("mysql://", "mysql+pymysql://", 1)

engine = create_engine(DATABASE_URL, pool_pre_ping=True)
Base = declarative_base()
Session = sessionmaker(bind=engine)


class Product(Base):
    __tablename__ = "products"

    id = Column(Integer, primary_key=True, autoincrement=True)
    product_code = Column(String(20), nullable=False, unique=True)
    name = Column(String(100), nullable=False)
    brand = Column(String(100), nullable=False)
    price = Column(Float, nullable=False)
    stock = Column(Integer, nullable=False)
    image = Column(String(255), nullable=False)

    orders = relationship("Order", back_populates="product")

    def to_dict(self):
        return {
            "id": self.id,
            "product_code": self.product_code,
            "name": self.name,
            "brand": self.brand,
            "price": self.price,
            "stock": self.stock,
            "image": self.image
        }


class Order(Base):
    __tablename__ = "orders"

    id = Column(Integer, primary_key=True, autoincrement=True)
    order_code = Column(String(50), nullable=False, unique=True)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    product_name = Column(String(100), nullable=False)
    quantity = Column(Integer, nullable=False)
    total_amount = Column(Float, nullable=False)
    order_date = Column(DateTime, nullable=False)
    status = Column(String(50), nullable=False)

    product = relationship("Product", back_populates="orders")

    def to_dict(self):
        return {
            "id": self.id,
            "order_id": self.order_code,
            "product_id": self.product.product_code if self.product else self.product_id,
            "product_name": self.product_name,
            "quantity": self.quantity,
            "total_amount": f"PHP {self.total_amount:,.0f}",
            "date": self.order_date.strftime("%Y-%m-%d %H:%M:%S"),
            "status": self.status
        }


Base.metadata.create_all(engine)


@app.route("/")
def home():
    return render_template("index.html")


@app.route("/products", methods=["GET"])
def get_products():
    session = Session()

    try:
        products = session.query(Product).all()
        return jsonify([product.to_dict() for product in products])

    except Exception as e:
        return jsonify({"status": "Failed", "message": str(e)}), 500

    finally:
        session.close()


@app.route("/orders", methods=["GET"])
def get_orders():
    session = Session()

    try:
        orders = session.query(Order).order_by(Order.order_date.desc()).all()
        return jsonify([order.to_dict() for order in orders])

    except Exception as e:
        return jsonify({"status": "Failed", "message": str(e)}), 500

    finally:
        session.close()


@app.route("/submit", methods=["POST"])
def submit_order():
    session = Session()

    try:
        data = request.get_json()

        if not data:
            return jsonify({"status": "Failed", "message": "No data received"}), 400

        product_id = data.get("product_id")
        quantity = int(data.get("quantity", 0))

        if quantity <= 0:
            return jsonify({"status": "Failed", "message": "Quantity must be greater than 0"}), 400

        product = session.query(Product).filter_by(id=product_id).first()

        if not product:
            return jsonify({"status": "Failed", "message": "Product not found"}), 404

        if product.stock < quantity:
            return jsonify({"status": "Failed", "message": "Insufficient stock"}), 400

        total = product.price * quantity

        if total <= 0:
            return jsonify({"status": "Failed", "message": "Invalid payment amount"}), 400

        product.stock -= quantity

        order_code = "ORD-" + datetime.now().strftime("%Y%m%d%H%M%S%f")

        new_order = Order(
            order_code=order_code,
            product_id=product.id,
            product_name=product.name,
            quantity=quantity,
            total_amount=total,
            order_date=datetime.now(),
            status="Paid"
        )

        session.add(new_order)
        session.commit()

        return jsonify({
            "status": "Success",
            "message": "Order placed successfully",
            "order_id": order_code,
            "product_name": product.name,
            "quantity": quantity,
            "total_amount": f"PHP {total:,.0f}",
            "remaining_stock": product.stock
        })

    except ValueError:
        session.rollback()
        return jsonify({"status": "Failed", "message": "Invalid quantity"}), 400

    except Exception as e:
        session.rollback()
        return jsonify({"status": "Failed", "message": str(e)}), 500

    finally:
        session.close()


@app.route("/cancel_order", methods=["POST"])
def cancel_order():
    session = Session()

    try:
        data = request.get_json()

        if not data or not data.get("order_id"):
            return jsonify({"status": "Failed", "message": "Missing order_id"}), 400

        order_id = str(data["order_id"]).strip()

        order = session.query(Order).filter_by(order_code=order_id).first()

        if not order:
            return jsonify({"status": "Failed", "message": "Order not found"}), 404

        product = session.query(Product).filter_by(id=order.product_id).first()

        if product:
            product.stock += order.quantity

        session.delete(order)
        session.commit()

        return jsonify({
            "status": "Success",
            "message": "Order cancelled successfully"
        })

    except Exception as e:
        session.rollback()
        return jsonify({"status": "Failed", "message": str(e)}), 500

    finally:
        session.close()


@app.route("/debug-db")
def debug_db():
    session = Session()

    try:
        product_count = session.query(Product).count()
        order_count = session.query(Order).count()

        return jsonify({
            "message": "Database connected successfully",
            "products": product_count,
            "orders": order_count
        })

    except Exception as e:
        return jsonify({
            "message": "Database connection failed",
            "error": str(e)
        }), 500

    finally:
        session.close()


if __name__ == "__main__":
    app.run(debug=True)