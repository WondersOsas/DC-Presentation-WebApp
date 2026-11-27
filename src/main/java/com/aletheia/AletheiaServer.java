package com.aletheia;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class AletheiaServer {
    private static final int PORT = Integer.parseInt(System.getenv().getOrDefault("PORT", "8080"));
    private static final int MAX_REQUEST_BYTES = 16_384;
    private static final int PASSWORD_ITERATIONS = 120_000;
    private static final int PASSWORD_BITS = 256;
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Map<String, Account> ACCOUNTS = new ConcurrentHashMap<>();
    private static final Map<String, String> SESSIONS = new ConcurrentHashMap<>();
    private static final Path WEB_ROOT = Path.of("web").toAbsolutePath().normalize();
    private static final Path DATA_FILE = Path.of("data", "users.db").toAbsolutePath().normalize();
    private static final Object STORE_LOCK = new Object();

    private AletheiaServer() {}

    public static void main(String[] args) throws IOException {
        loadAccounts();
        if (!Files.isDirectory(WEB_ROOT)) {
            throw new IOException("Cannot find the web/ folder. Run this command from the Aletheia project directory.");
        }
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", PORT), 0);
        server.setExecutor(Executors.newFixedThreadPool(Math.max(4, Runtime.getRuntime().availableProcessors())));
        server.createContext("/api/auth/signup", AletheiaServer::signup);
        server.createContext("/api/auth/signin", AletheiaServer::signin);
        server.createContext("/api/auth/signout", AletheiaServer::signout);
        server.createContext("/api/session", AletheiaServer::session);
        server.createContext("/", AletheiaServer::staticFile);
        server.start();
        System.out.printf("Aletheia is ready at http://localhost:%d%n", PORT);
        System.out.println("Account records are stored in data/users.db. Press Ctrl+C to stop.");
    }

    private static void signup(HttpExchange exchange) throws IOException {
        if (!requireMethod(exchange, "POST")) return;
        try {
            Map<String, String> body = readJson(exchange);
            String name = body.getOrDefault("name", "").trim();
            String email = body.getOrDefault("email", "").trim().toLowerCase();
            String password = body.getOrDefault("password", "");
            if (name.isBlank() || name.length() > 80) {
                respond(exchange, 400, "{\"error\":\"Please enter a name of 1–80 characters.\"}");
                return;
            }
            if (!email.matches("^[a-zA-Z0-9._%+-]+@gmail\\.com$")) {
                respond(exchange, 400, "{\"error\":\"Please use a valid Gmail address.\"}");
                return;
            }
            if (password.length() < 8 || password.length() > 256) {
                respond(exchange, 400, "{\"error\":\"Your password must be between 8 and 256 characters.\"}");
                return;
            }
            String salt = randomToken(16);
            String passwordHash = passwordHash(password, salt);
            Account account = new Account(email, name, salt, passwordHash, Instant.now().toString(), Instant.now().toString());
            synchronized (STORE_LOCK) {
                if (ACCOUNTS.containsKey(email)) {
                    respond(exchange, 409, "{\"error\":\"An account already exists for that Gmail address. Try signing in instead.\"}");
                    return;
                }
                ACCOUNTS.put(email, account);
                try {
                    saveAccounts();
                } catch (IOException exception) {
                    ACCOUNTS.remove(email);
                    throw exception;
                }
            }
            startSession(exchange, account);
        } catch (IllegalArgumentException exception) {
            respond(exchange, 400, "{\"error\":" + json(exception.getMessage()) + "}");
        } catch (IOException exception) {
            System.err.println("Could not save Aletheia account: " + exception.getMessage());
            respond(exchange, 500, "{\"error\":\"Your account could not be saved. Check that the app can write to its data folder.\"}");
        }
    }

    private static void signin(HttpExchange exchange) throws IOException {
        if (!requireMethod(exchange, "POST")) return;
        try {
            Map<String, String> body = readJson(exchange);
            String email = body.getOrDefault("email", "").trim().toLowerCase();
            String password = body.getOrDefault("password", "");
            Account account = ACCOUNTS.get(email);
            if (account == null || password.length() > 256
                    || !constantTimeEquals(account.passwordHash, passwordHash(password, account.salt))) {
                respond(exchange, 401, "{\"error\":\"That Gmail address or password doesn’t match an account.\"}");
                return;
            }
            Account updated = account.withLastLogin(Instant.now().toString());
            synchronized (STORE_LOCK) {
                ACCOUNTS.put(email, updated);
                saveAccounts();
            }
            startSession(exchange, updated);
        } catch (IllegalArgumentException exception) {
            respond(exchange, 400, "{\"error\":" + json(exception.getMessage()) + "}");
        } catch (IOException exception) {
            System.err.println("Could not update Aletheia account activity: " + exception.getMessage());
            respond(exchange, 500, "{\"error\":\"Your sign-in could not be recorded. Please try again.\"}");
        }
    }

    private static void signout(HttpExchange exchange) throws IOException {
        if (!requireMethod(exchange, "POST")) return;
        String token = cookie(exchange, "aletheia_session");
        if (token != null) SESSIONS.remove(token);
        exchange.getResponseHeaders().add("Set-Cookie", "aletheia_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0");
        respond(exchange, 200, "{\"signedOut\":true}");
    }

    private static void session(HttpExchange exchange) throws IOException {
        if (!requireMethod(exchange, "GET")) return;
        String token = cookie(exchange, "aletheia_session");
        Account account = token == null ? null : ACCOUNTS.get(SESSIONS.get(token));
        if (account == null) {
            respond(exchange, 200, "{\"authenticated\":false}");
            return;
        }
        respond(exchange, 200, "{\"authenticated\":true,\"user\":" + publicUser(account) + "}");
    }

    private static void startSession(HttpExchange exchange, Account account) throws IOException {
        String token = randomToken(32);
        SESSIONS.put(token, account.email);
        exchange.getResponseHeaders().add("Set-Cookie",
                "aletheia_session=" + token + "; Path=/; HttpOnly; SameSite=Strict");
        respond(exchange, 200, "{\"user\":" + publicUser(account) + "}");
        System.out.printf("Account activity: %s (%s)%n", account.email, account.lastLogin);
    }

    private static String publicUser(Account account) {
        return "{\"name\":" + json(account.name) + ",\"email\":" + json(account.email)
                + ",\"createdAt\":" + json(account.createdAt) + "}";
    }

    private static boolean requireMethod(HttpExchange exchange, String method) throws IOException {
        if (method.equals(exchange.getRequestMethod())) return true;
        exchange.getResponseHeaders().set("Allow", method);
        respond(exchange, 405, "{\"error\":\"Method not allowed.\"}");
        return false;
    }

    private static Map<String, String> readJson(HttpExchange exchange) throws IOException {
        byte[] bytes = exchange.getRequestBody().readNBytes(MAX_REQUEST_BYTES + 1);
        if (bytes.length > MAX_REQUEST_BYTES) throw new IllegalArgumentException("The request is too large.");
        String body = new String(bytes, StandardCharsets.UTF_8);
        return Map.of(
                "name", jsonField(body, "name"),
                "email", jsonField(body, "email"),
                "password", jsonField(body, "password")
        );
    }

    private static String jsonField(String json, String key) {
        Pattern pattern = Pattern.compile("\"" + Pattern.quote(key) + "\"\\s*:\\s*\"((?:\\\\.|[^\"\\\\])*)\"");
        Matcher matcher = pattern.matcher(json);
        if (!matcher.find()) return "";
        String encoded = matcher.group(1);
        StringBuilder value = new StringBuilder();
        for (int i = 0; i < encoded.length(); i++) {
            char character = encoded.charAt(i);
            if (character != '\\' || i + 1 >= encoded.length()) {
                value.append(character);
                continue;
            }
            char escaped = encoded.charAt(++i);
            switch (escaped) {
                case '"', '\\', '/' -> value.append(escaped);
                case 'b' -> value.append('\b');
                case 'f' -> value.append('\f');
                case 'n' -> value.append('\n');
                case 'r' -> value.append('\r');
                case 't' -> value.append('\t');
                case 'u' -> {
                    if (i + 4 >= encoded.length()) throw new IllegalArgumentException("Invalid JSON escape.");
                    try {
                        value.append((char) Integer.parseInt(encoded.substring(i + 1, i + 5), 16));
                    } catch (NumberFormatException exception) {
                        throw new IllegalArgumentException("Invalid JSON escape.");
                    }
                    i += 4;
                }
                default -> throw new IllegalArgumentException("Invalid JSON escape.");
            }
        }
        return value.toString();
    }

    private static String cookie(HttpExchange exchange, String name) {
        String header = exchange.getRequestHeaders().getFirst("Cookie");
        if (header == null) return null;
        for (String part : header.split(";")) {
            String[] pair = part.trim().split("=", 2);
            if (pair.length == 2 && pair[0].equals(name)) {
                return URLDecoder.decode(pair[1], StandardCharsets.UTF_8);
            }
        }
        return null;
    }

    private static String passwordHash(String password, String salt) {
        PBEKeySpec spec = new PBEKeySpec(password.toCharArray(), Base64.getUrlDecoder().decode(salt), PASSWORD_ITERATIONS, PASSWORD_BITS);
        try {
            byte[] hash = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
            return Base64.getUrlEncoder().withoutPadding().encodeToString(hash);
        } catch (Exception exception) {
            throw new IllegalStateException("The configured password hashing algorithm is unavailable.", exception);
        } finally {
            spec.clearPassword();
        }
    }

    private static boolean constantTimeEquals(String first, String second) {
        return MessageDigest.isEqual(first.getBytes(StandardCharsets.UTF_8), second.getBytes(StandardCharsets.UTF_8));
    }

    private static String randomToken(int bytes) {
        byte[] value = new byte[bytes];
        RANDOM.nextBytes(value);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(value);
    }

    private static String json(String value) {
        StringBuilder result = new StringBuilder("\"");
        for (char character : value.toCharArray()) {
            switch (character) {
                case '"' -> result.append("\\\"");
                case '\\' -> result.append("\\\\");
                case '\b' -> result.append("\\b");
                case '\f' -> result.append("\\f");
                case '\n' -> result.append("\\n");
                case '\r' -> result.append("\\r");
                case '\t' -> result.append("\\t");
                default -> {
                    if (character < 0x20) result.append(String.format("\\u%04x", (int) character));
                    else result.append(character);
                }
            }
        }
        return result.append('"').toString();
    }

    private static void loadAccounts() throws IOException {
        if (!Files.exists(DATA_FILE)) return;
        for (String line : Files.readAllLines(DATA_FILE, StandardCharsets.UTF_8)) {
            if (line.isBlank()) continue;
            String[] fields = line.split("\\t", -1);
            if (fields.length != 6) throw new IOException("The account database contains an invalid record.");
            try {
                Account account = new Account(decode(fields[0]), decode(fields[1]), fields[2], fields[3], fields[4], fields[5]);
                ACCOUNTS.put(account.email, account);
            } catch (IllegalArgumentException exception) {
                throw new IOException("The account database contains an invalid record.", exception);
            }
        }
    }

    private static void saveAccounts() throws IOException {
        Files.createDirectories(DATA_FILE.getParent());
        StringBuilder contents = new StringBuilder();
        for (Account account : ACCOUNTS.values()) {
            contents.append(encode(account.email)).append('\t')
                    .append(encode(account.name)).append('\t')
                    .append(account.salt).append('\t')
                    .append(account.passwordHash).append('\t')
                    .append(account.createdAt).append('\t')
                    .append(account.lastLogin).append('\n');
        }
        Path temporary = DATA_FILE.resolveSibling(DATA_FILE.getFileName() + ".tmp");
        Files.writeString(temporary, contents, StandardCharsets.UTF_8);
        try {
            Files.move(temporary, DATA_FILE, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } catch (AtomicMoveNotSupportedException exception) {
            Files.move(temporary, DATA_FILE, StandardCopyOption.REPLACE_EXISTING);
        }
    }

    private static String encode(String value) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(value.getBytes(StandardCharsets.UTF_8));
    }

    private static String decode(String value) {
        return new String(Base64.getUrlDecoder().decode(value), StandardCharsets.UTF_8);
    }

    private static void staticFile(HttpExchange exchange) throws IOException {
        if (!requireMethod(exchange, "GET")) return;
        String path = exchange.getRequestURI().getPath();
        if (path.equals("/")) path = "/index.html";
        Path file = WEB_ROOT.resolve(path.substring(1)).normalize();
        if (!file.startsWith(WEB_ROOT) || !Files.isRegularFile(file)) {
            respond(exchange, 404, "Not found");
            return;
        }
        String type = switch (file.getFileName().toString().toLowerCase()) {
            case "index.html" -> "text/html; charset=utf-8";
            case "styles.css" -> "text/css; charset=utf-8";
            case "app.js" -> "text/javascript; charset=utf-8";
            case "favicon.svg" -> "image/svg+xml";
            default -> "application/octet-stream";
        };
        byte[] content = Files.readAllBytes(file);
        setSecurityHeaders(exchange);
        exchange.getResponseHeaders().set("Content-Type", type);
        exchange.getResponseHeaders().set("Cache-Control", file.getFileName().toString().equals("index.html") ? "no-cache" : "public, max-age=3600");
        exchange.sendResponseHeaders(200, content.length);
        try (var output = exchange.getResponseBody()) {
            output.write(content);
        }
    }

    private static void respond(HttpExchange exchange, int status, String body) throws IOException {
        byte[] content = body.getBytes(StandardCharsets.UTF_8);
        setSecurityHeaders(exchange);
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        exchange.getResponseHeaders().set("Cache-Control", "no-store");
        exchange.sendResponseHeaders(status, content.length);
        try (var output = exchange.getResponseBody()) {
            output.write(content);
        }
    }

    private static void setSecurityHeaders(HttpExchange exchange) {
        exchange.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
        exchange.getResponseHeaders().set("Referrer-Policy", "strict-origin-when-cross-origin");
        exchange.getResponseHeaders().set("Content-Security-Policy",
                "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; script-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'");
    }

    private record Account(String email, String name, String salt, String passwordHash, String createdAt, String lastLogin) {
        private Account withLastLogin(String value) {
            return new Account(email, name, salt, passwordHash, createdAt, value);
        }
    }
}
