import db.DatabaseConnection;

import java.sql.*;
import java.util.Random;
import java.util.Scanner;

/**
 * My Padosi - Simple & Clean Console Application
 * Core Modules: Users, Listings, Requests, Transactions
 */
public class App {

    private static final Scanner sc = new Scanner(System.in);

    public static void main(String[] args) {
        try (Connection conn = DatabaseConnection.getConnection()) {
            while (true) {
                System.out.println("\n==========================================");
                System.out.println("                MY PADOSI                 ");
                System.out.println("  \"Before you buy it, ask your Padosi\"    ");
                System.out.println("==========================================");
                System.out.println("1. Users");
                System.out.println("2. Listings");
                System.out.println("3. Requests");
                System.out.println("4. Transactions");
                System.out.println("5. Exit");
                System.out.print("Enter choice (1-5): ");

                int choice = 0;
                if (sc.hasNextInt()) {
                    choice = sc.nextInt();
                }
                sc.nextLine(); // Clear newline

                switch (choice) {
                    case 1:
                        manageUsers(conn);
                        break;
                    case 2:
                        manageListings(conn);
                        break;
                    case 3:
                        manageRequests(conn);
                        break;
                    case 4:
                        manageTransactions(conn);
                        break;
                    case 5:
                        System.out.println("\nThank you for using My Padosi! Goodbye.");
                        return;
                    default:
                        System.out.println("[!] Invalid choice! Please enter a number from 1 to 5.");
                }
            }
        } catch (SQLException e) {
            System.err.println("Database Error: " + e.getMessage());
        }
    }

    // =========================================================================
    // 1. USERS: VIEW & REGISTER (WITH TRUST VALUE)
    // =========================================================================
    private static void manageUsers(Connection conn) throws SQLException {
        String sql = "SELECT id, full_name, phone, email, trust_score FROM users ORDER BY id ASC";
        try (Statement st = conn.createStatement(); ResultSet rs = st.executeQuery(sql)) {
            System.out.println("\n--- USERS LIST ---");
            System.out.println("+----+----------------------+------------+---------------------+-------------+");
            System.out.println("| ID | Name                 | Phone      | Email               | Trust Score |");
            System.out.println("+----+----------------------+------------+---------------------+-------------+");
            while (rs.next()) {
                System.out.printf("| %-2d | %-20s | %-10s | %-19s | %-11d |\n",
                        rs.getInt("id"), rs.getString("full_name"), rs.getString("phone"),
                        rs.getString("email"), rs.getInt("trust_score"));
            }
            System.out.println("+----+----------------------+------------+---------------------+-------------+");
        }

        System.out.print("\nDo you want to register a new user? (y/n): ");
        if (!sc.nextLine().trim().equalsIgnoreCase("y"))
            return;

        System.out.print("Enter Full Name: ");
        String name = sc.nextLine().trim();

        System.out.print("Enter Phone (10 digits): ");
        String phone = sc.nextLine().trim();
        if (!phone.matches("^[6-9]\\d{9}$")) {
            System.out.println("[!] Invalid Phone! Must be a 10-digit number starting with 6-9.");
            return;
        }

        System.out.print("Enter Email: ");
        String email = sc.nextLine().trim();
        if (!email.matches("^[\\w.-]+@[\\w.-]+\\.[a-zA-Z]{2,}$")) {
            System.out.println("[!] Invalid Email format (e.g. name@example.com).");
            return;
        }

        System.out.print("Enter Initial Trust Value (1-100) [default 100]: ");
        String trustInput = sc.nextLine().trim();
        int trust = trustInput.isEmpty() ? 100 : Integer.parseInt(trustInput);

        String insertSql = "INSERT INTO users (full_name, phone, email, password_hash, society_or_area, pin_code, trust_score) "
                +
                "VALUES (?, ?, ?, 'pass123', 'Green Glen Layout', '560103', ?)";
        try (PreparedStatement ps = conn.prepareStatement(insertSql)) {
            ps.setString(1, name);
            ps.setString(2, phone);
            ps.setString(3, email);
            ps.setInt(4, trust);
            ps.executeUpdate();
            System.out.println(">> SUCCESS: User '" + name + "' registered with Trust Value " + trust + "!");
        }
    }

    // =========================================================================
    // 2. LISTINGS: VIEW & SHARE ITEMS
    // =========================================================================
    private static void manageListings(Connection conn) throws SQLException {
        String sql = "SELECT id, title, category, price, security_deposit, status FROM listings ORDER BY id ASC";
        try (Statement st = conn.createStatement(); ResultSet rs = st.executeQuery(sql)) {
            System.out.println("\n--- AVAILABLE LISTINGS ---");
            System.out.println(
                    "+----+------------------------------+-------------+------------+--------------+-----------+");
            System.out.println(
                    "| ID | Item Name                    | Category    | Price (Rs) | Deposit (Rs) | Status    |");
            System.out.println(
                    "+----+------------------------------+-------------+------------+--------------+-----------+");
            while (rs.next()) {
                System.out.printf("| %-2d | %-28s | %-11s | %-10.2f | %-12.2f | %-9s |\n",
                        rs.getInt("id"), rs.getString("title"), rs.getString("category"),
                        rs.getDouble("price"), rs.getDouble("security_deposit"), rs.getString("status"));
            }
            System.out.println(
                    "+----+------------------------------+-------------+------------+--------------+-----------+");
        }

        System.out.print("\nDo you want to post an item? (y/n): ");
        if (!sc.nextLine().trim().equalsIgnoreCase("y"))
            return;

        System.out.print("Item Title: ");
        String title = sc.nextLine().trim();

        System.out.print("Category (Tools/Appliances/Bicycles/Books/Other) [default Other]: ");
        String cat = sc.nextLine().trim();
        if (cat.isEmpty())
            cat = "Other";

        System.out.print("Rent Price per day in Rs: ");
        double price = sc.nextDouble();

        System.out.print("Security Deposit in Rs: ");
        double deposit = sc.nextDouble();
        sc.nextLine(); // Clear buffer

        String insertSql = "INSERT INTO listings (owner_id, title, category, listing_type, price, security_deposit, society_or_area, status) "
                +
                "VALUES (3, ?, ?, 'RENT', ?, ?, 'Green Glen Layout', 'AVAILABLE')";
        try (PreparedStatement ps = conn.prepareStatement(insertSql)) {
            ps.setString(1, title);
            ps.setString(2, cat);
            ps.setDouble(3, price);
            ps.setDouble(4, deposit);
            ps.executeUpdate();
            System.out.println(">> SUCCESS: Item '" + title + "' posted successfully!");
        }
    }

    // =========================================================================
    // 3. REQUESTS: VIEW & ASK PADOSI
    // =========================================================================
    private static void manageRequests(Connection conn) throws SQLException {
        String sql = "SELECT id, title, category, budget, is_urgent, status FROM requests ORDER BY id ASC";
        try (Statement st = conn.createStatement(); ResultSet rs = st.executeQuery(sql)) {
            System.out.println("\n--- COMMUNITY REQUESTS ---");
            System.out.println(
                    "+----+----------------------------------+-------------+-------------+----------+--------+");
            System.out.println(
                    "| ID | Need / Request                   | Category    | Budget (Rs) | Urgent?  | Status |");
            System.out.println(
                    "+----+----------------------------------+-------------+-------------+----------+--------+");
            while (rs.next()) {
                String urgent = rs.getBoolean("is_urgent") ? "YES(SOS)" : "NO";
                System.out.printf("| %-2d | %-32s | %-11s | %-11.2f | %-8s | %-6s |\n",
                        rs.getInt("id"), rs.getString("title"), rs.getString("category"),
                        rs.getDouble("budget"), urgent, rs.getString("status"));
            }
            System.out.println(
                    "+----+----------------------------------+-------------+-------------+----------+--------+");
        }

        System.out.print("\nDo you want to post a request? (y/n): ");
        if (!sc.nextLine().trim().equalsIgnoreCase("y"))
            return;

        System.out.print("What do you need?: ");
        String need = sc.nextLine().trim();

        System.out.print("Category (Tools/Appliances/Emergency/Other) [default Other]: ");
        String cat = sc.nextLine().trim();
        if (cat.isEmpty())
            cat = "Other";

        System.out.print("Budget in Rs (0 for free): ");
        double budget = sc.nextDouble();
        sc.nextLine(); // Clear buffer

        System.out.print("Is this an Emergency SOS? (y/n) [default n]: ");
        boolean urgent = sc.nextLine().trim().equalsIgnoreCase("y");

        String insertSql = "INSERT INTO requests (requester_id, title, category, budget, is_urgent, society_or_area, status) "
                +
                "VALUES (3, ?, ?, ?, ?, 'Green Glen Layout', 'OPEN')";
        try (PreparedStatement ps = conn.prepareStatement(insertSql)) {
            ps.setString(1, need);
            ps.setString(2, cat);
            ps.setDouble(3, budget);
            ps.setBoolean(4, urgent);
            ps.executeUpdate();
            System.out.println(">> SUCCESS: Request broadcasted to your neighbours!");
        }
    }

    // =========================================================================
    // 4. TRANSACTIONS: VIEW & BORROW / RENT ITEM
    // =========================================================================
    private static void manageTransactions(Connection conn) throws SQLException {
        String sql = "SELECT t.id, t.listing_id, l.title, t.agreed_price, t.agreed_deposit, t.handshake_otp, t.status " +
                     "FROM transactions t JOIN listings l ON t.listing_id = l.id ORDER BY t.id ASC";
        try (Statement st = conn.createStatement(); ResultSet rs = st.executeQuery(sql)) {
            System.out.println("\n--- TRANSACTIONS & OTPS ---");
            System.out.println("+----+---------+------------------------------+------------+---------------+-------+-----------+");
            System.out.println("| ID | Item ID | Item Name                    | Price (Rs) | Deposit (Rs)  | OTP   | Status    |");
            System.out.println("+----+---------+------------------------------+------------+---------------+-------+-----------+");
            while (rs.next()) {
                System.out.printf("| %-2d | %-7d | %-28s | %-10.2f | %-13.2f | %-5s | %-9s |\n",
                        rs.getInt("id"), rs.getInt("listing_id"), rs.getString("title"),
                        rs.getDouble("agreed_price"), rs.getDouble("agreed_deposit"),
                        rs.getString("handshake_otp"), rs.getString("status"));
            }
            System.out.println("+----+---------+------------------------------+------------+---------------+-------+-----------+");
        }

        System.out.print("\nDo you want to borrow/rent an item? (y/n): ");
        if (!sc.nextLine().trim().equalsIgnoreCase("y")) return;

        System.out.print("Enter Item ID to borrow: ");
        int itemId = sc.nextInt();
        sc.nextLine(); // Clear buffer

        // Check item availability using PreparedStatement
        String checkSql = "SELECT title, owner_id, price, security_deposit, status FROM listings WHERE id = ?";
        try (PreparedStatement ps = conn.prepareStatement(checkSql)) {
            ps.setInt(1, itemId);
            ResultSet rs = ps.executeQuery();

            if (!rs.next()) {
                System.out.println("[!] No item found with ID " + itemId);
                return;
            }
            if (!"AVAILABLE".equalsIgnoreCase(rs.getString("status"))) {
                System.out.println("[!] Item is already " + rs.getString("status") + "!");
                return;
            }

            String title = rs.getString("title");
            int ownerId = rs.getInt("owner_id");
            double price = rs.getDouble("price");
            double deposit = rs.getDouble("security_deposit");
            String otp = String.valueOf(1000 + new Random().nextInt(9000));

            // Insert transaction using PreparedStatement
            String tSql = "INSERT INTO transactions (listing_id, borrower_id, owner_id, agreed_price, agreed_deposit, start_date, handshake_otp, status) " +
              "VALUES (?, 3, ?, ?, ?, CURDATE(), ?, 'ACTIVE')";
            try (PreparedStatement tps = conn.prepareStatement(tSql)) {
                tps.setInt(1, itemId);
                tps.setInt(2, ownerId);
                tps.setDouble(3, price);
                tps.setDouble(4, deposit);
                tps.setString(5, otp);
                tps.executeUpdate();
            }

            // Update listing status using PreparedStatement
            try (PreparedStatement ups = conn.prepareStatement("UPDATE listings SET status = 'OCCUPIED' WHERE id = ?")) {
                ups.setInt(1, itemId);
                ups.executeUpdate();
            }

            System.out.println("\n>> BOOKING CONFIRMED for '" + title + "'!");
            System.out.println(">> Handshake OTP for pickup: " + otp);
        }
    }
}
