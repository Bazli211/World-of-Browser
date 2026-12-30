// Ephemeral, CI-only TURN fixture. The sole permitted peer is this runner.
package main
import (
 "bufio"
 "fmt"
 "net"
 "os"
 "github.com/pion/turn/v4"
)

func main() {
 host:=os.Args[1]
 ip:=net.ParseIP(host)
 if ip==nil||ip.To4()==nil||!ip.IsPrivate(){panic("requires private CI interface")}
 input:=bufio.NewScanner(os.Stdin)
 if !input.Scan(){panic("fixture setup failed")}
 key:=turn.GenerateAuthKey("test","friends",input.Text())
 conn,err:=net.ListenPacket("udp4",host+":0")
 if err!=nil{panic(err)}
 service,err:=turn.NewServer(turn.ServerConfig{
   Realm:"friends",
   AuthHandler:func(user,realm string,src net.Addr)([]byte,bool){
     return key,user=="test"&&realm=="friends"&&src.(*net.UDPAddr).IP.Equal(ip)
   },
   PacketConnConfigs:[]turn.PacketConnConfig{{
     PacketConn:conn,
     PermissionHandler:func(_ net.Addr,peer net.IP)bool{return peer.Equal(ip)},
     RelayAddressGenerator:&turn.RelayAddressGeneratorStatic{RelayAddress:ip,Address:host},
   }},
 })
 if err!=nil{panic(err)}
 defer service.Close()
 fmt.Println(conn.LocalAddr().(*net.UDPAddr).Port)
 input.Scan()
}
