<?php
// status_checker.php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');

if (!isset($_GET['address'])) {
    echo json_encode(["online" => false]);
    exit;
}

// 1. Split the address and keep ONLY the IP (removes the port)
$address = $_GET['address'];
$parts = explode(':', $address);

// 2. Strictly sanitize the IP to prevent command injection
$ip = preg_replace('/[^a-zA-Z0-9\.-]/', '', $parts[0]);

$online = false;

// 3. Try a real ICMP Ping (checks if the machine itself is online)
if (function_exists('exec')) {
    // Detect if your web host is Windows or Linux to use the correct ping command
    $pingCommand = (stristr(PHP_OS, 'WIN')) ? "ping -n 1 -w 1000 $ip" : "ping -c 1 -W 1 $ip";
    
    exec($pingCommand, $output, $result);
    
    // Result 0 means the ping was successful and the machine responded
    if ($result === 0) {
        $online = true;
    }
}

// 4. Fallback: If your web host blocks exec() for security reasons, 
// check if standard Port 80 (HTTP) is open on that IP.
if (!$online) {
    $connection = @fsockopen($ip, 80, $errno, $errstr, 1);
    if (is_resource($connection)) {
        fclose($connection);
        $online = true;
    }
}

// 5. Send the result back to your JavaScript
echo json_encode([
    "online" => $online,
    "ip_checked" => $ip // This will let you see in the console that the port was removed
]);
?>