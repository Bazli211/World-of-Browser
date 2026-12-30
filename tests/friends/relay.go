// Ephemeral STUN or TURN for the browser tests. Permit only the local runner
// or the two isolated test gateways. Relay peers must be on this fixture.
package main
import (
 "bufio"
 "fmt"
 "net"
 "os"
 "github.com/pion/turn/v4"
 "github.com/pion/stun/v3"
)

// Transit has no internet route. Only answer binding requests from the two
// simulated home gateways. Never carry a game packet in this configuration.
func bindings(conn net.PacketConn) {
 buf:=make([]byte,2048)
 for {
   n,from,err:=conn.ReadFrom(buf)
   if err!=nil{return}
   addr:=from.(*net.UDPAddr)
   if addr.IP.String()!="10.99.0.41"&&addr.IP.String()!="10.99.0.42"{continue}
   m:=&stun.Message{Raw:buf[:n]}
   if m.Decode()!=nil||m.Type!=stun.BindingRequest{continue}
   reply:=stun.MustBuild(stun.NewTransactionIDSetter(m.TransactionID),stun.BindingSuccess,
     &stun.XORMappedAddress{IP:addr.IP,Port:addr.Port},stun.Fingerprint)
   conn.WriteTo(reply.Raw,addr)
   fmt.Fprintln(os.Stderr,"STUN binding served for simulated gateway",addr.IP.String())
 }
}

func main() {
 host:=os.Args[1]
 ip:=net.ParseIP(host)
 if ip==nil||ip.To4()==nil||!ip.IsPrivate(){panic("requires private CI interface")}
 input:=bufio.NewScanner(os.Stdin)
 if !input.Scan(){panic("fixture setup failed")}
 key:=turn.GenerateAuthKey("test","friends",input.Text())
 conn,err:=net.ListenPacket("udp4",host+":0")
 if err!=nil{panic(err)}
 if len(os.Args)==3&&os.Args[2]=="stun"{
   defer conn.Close()
   go bindings(conn)
   fmt.Println(conn.LocalAddr().(*net.UDPAddr).Port)
   input.Scan()
   return
 }
 allowed:=func(peer net.IP)bool {
   if len(os.Args)==3&&os.Args[2]=="turn"{
     return peer.String()=="10.99.0.41"||peer.String()=="10.99.0.42"
   }
   return peer.Equal(ip)
 }
 service,err:=turn.NewServer(turn.ServerConfig{
   Realm:"friends",
   AuthHandler:func(user,realm string,src net.Addr)([]byte,bool){
     return key,user=="test"&&realm=="friends"&&allowed(src.(*net.UDPAddr).IP)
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
