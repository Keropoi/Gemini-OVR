using System.Net;
using System.Net.Sockets;
using System.Text;

internal static class Chatbox
{
    public static readonly IPEndPoint Destination = new(IPAddress.Loopback, 9000);

    public static async Task Send(string caption, IPEndPoint destination, CancellationToken cancel)
    {
        caption = caption.Replace('\0', ' ').Trim();
        if (caption.Length == 0) return;
        if (caption.Length > 144)
        {
            int end = char.IsHighSurrogate(caption[142]) ? 142 : 143;
            caption = caption[..end] + "…";
        }

        using var packet = new MemoryStream();
        void WriteOscString(string value)
        {
            packet.Write(Encoding.UTF8.GetBytes(value));
            packet.WriteByte(0);
            while (packet.Length % 4 != 0) packet.WriteByte(0);
        }
        WriteOscString("/chatbox/input");
        WriteOscString(",sTF"); // text, send immediately, silent notification
        WriteOscString(caption);
        using var udp = new UdpClient(AddressFamily.InterNetwork);
        await udp.SendAsync(packet.ToArray(), destination, cancel);
    }
}
