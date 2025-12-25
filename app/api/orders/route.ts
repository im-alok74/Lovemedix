import { type NextRequest, NextResponse } from "next/server"
import { sql } from "@/lib/db"
import { getCurrentUser } from "@/lib/auth"

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { deliveryAddress, phone, cartItems } = await request.json()

    if (!deliveryAddress || !phone || !cartItems || cartItems.length === 0) {
      return NextResponse.json({ error: "Invalid order data" }, { status: 400 })
    }

    // Calculate total
    const subtotal = cartItems.reduce(
      (total: number, item: any) => total + Number.parseFloat(item.mrp) * item.quantity,
      0,
    )
    const deliveryFee = subtotal >= 500 ? 0 : 40
    const totalAmount = subtotal + deliveryFee

    // Generate unique order number
    const orderNumber = `LM${Date.now()}${Math.floor(Math.random() * 1000)}`

    // Create order
    const orderResult = await sql`
      INSERT INTO orders (
        user_id, 
        order_number, 
        total_amount, 
        delivery_address, 
        delivery_status, 
        payment_status,
        payment_method
      )
      VALUES (
        ${user.id},
        ${orderNumber},
        ${totalAmount},
        ${deliveryAddress},
        'pending',
        'pending',
        'cod'
      )
      RETURNING id, order_number
    `

    const orderId = orderResult[0].id

    // Add order items
    for (const item of cartItems) {
      await sql`
        INSERT INTO order_items (order_id, medicine_id, quantity, price)
        VALUES (${orderId}, ${item.medicine_id}, ${item.quantity}, ${item.mrp})
      `
    }

    // Clear user's cart
    await sql`DELETE FROM cart WHERE user_id = ${user.id}`

    return NextResponse.json({
      success: true,
      orderNumber: orderResult[0].order_number,
      orderId: orderId,
    })
  } catch (error) {
    console.error("[v0] Order creation error:", error)
    return NextResponse.json({ error: "Failed to create order" }, { status: 500 })
  }
}
