package db;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.Properties;


public class DatabaseConnection {

    private static String url = "jdbc:mysql://localhost:3306/mypadosi?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC";
    private static String user = "root";
    private static String password = System.getenv().getOrDefault("DB_PASSWORD", "");

    static {
        loadConfiguration();
        try {
            // Explicitly load the MySQL JDBC driver
            Class.forName("com.mysql.cj.jdbc.Driver");
        } catch (ClassNotFoundException e) {
            System.err.println("[DatabaseConnection] MySQL Driver not found in classpath!");
            e.printStackTrace();
        }
    }

    private static void loadConfiguration() {
        Properties props = new Properties();
        // Try reading from file path first
        File propFile = new File("resources/db.properties");
        if (propFile.exists()) {
            try (InputStream in = new FileInputStream(propFile)) {
                props.load(in);
                applyProperties(props);
                return;
            } catch (Exception e) {
                System.err.println("[DatabaseConnection] Error reading resources/db.properties: " + e.getMessage());
            }
        }

        // Try reading from classloader classpath
        try (InputStream in = DatabaseConnection.class.getClassLoader().getResourceAsStream("db.properties")) {
            if (in != null) {
                props.load(in);
                applyProperties(props);
                return;
            }
        } catch (Exception ignored) {}

        // Fallback to parent directory path if run from a subfolder
        File fallbackFile = new File("../resources/db.properties");
        if (fallbackFile.exists()) {
            try (InputStream in = new FileInputStream(fallbackFile)) {
                props.load(in);
                applyProperties(props);
            } catch (Exception ignored) {}
        }
    }

    private static void applyProperties(Properties props) {
        if (props.containsKey("db.url")) url = props.getProperty("db.url").trim();
        if (props.containsKey("db.user")) user = props.getProperty("db.user").trim();
        if (props.containsKey("db.password")) password = props.getProperty("db.password").trim();
    }

    /**
     * Obtains a new database connection.
     * Callers should close this connection via try-with-resources.
     *
     * @return active java.sql.Connection
     * @throws SQLException if a database access error occurs
     */
    public static Connection getConnection() throws SQLException {
        return DriverManager.getConnection(url, user, password);
    }

    /**
     * Verifies the connection and prints diagnostic information.
     *
     * @return true if connection succeeded, false otherwise
     */
    public static boolean testConnection() {
        System.out.println("Connecting to: " + url);
        System.out.println("DB User: " + user);
        try (Connection conn = getConnection()) {
            boolean valid = conn != null && !conn.isClosed();
            if (valid) {
                System.out.println("SUCCESS: Connected to MySQL (" + conn.getMetaData().getDatabaseProductName()
                    + " v" + conn.getMetaData().getDatabaseProductVersion() + ")");
                return true;
            }
        } catch (SQLException e) {
            System.err.println("FAILED: Could not connect to database.");
            System.err.println("Error code: " + e.getErrorCode());
            System.err.println("Message: " + e.getMessage());
        }
        return false;
    }
    /**
     * Standalone main method to test database connectivity quickly.
     */
    public static void main(String[] args) {
        System.out.println("--- Testing My Padosi Database Connection ---");
        boolean ok = testConnection();
        if (ok) {
            System.out.println("--- Database connection test PASSED! ---");
        } else {
            System.err.println("--- Database connection test FAILED! ---");
            System.exit(1);
        }
    }
}
